import { useState, useEffect } from "react";

import { supabase } from "./supabaseClient";
import "./App.css";
import AdminLogin from "./AdminLogin";
import emailjs from "@emailjs/browser";

function App() {
  const [adminUser, setAdminUser] = useState(null);
  const [adminChecked, setAdminChecked] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [availableRooms, setAvailableRooms] = useState(null);
const [availabilityMessage, setAvailabilityMessage] = useState("");
const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
const [availabilityError, setAvailabilityError] = useState("");
  const filteredBookings = bookings.filter((booking) =>
    booking.guest_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    booking.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalBookings = bookings.length;
  const pendingBookings = bookings.filter(
    (booking) => booking.status === "Pending"
  ).length;

  const approvedBookings = bookings.filter(
    (booking) => booking.status === "Approved"
  ).length;

  const rejectedBookings = bookings.filter(
    (booking) => booking.status === "Rejected"
  ).length;

  const [bookingsLoading, setBookingsLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAdminUser(data.session?.user ?? null);
      setAdminChecked(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setAdminUser(session?.user ?? null);
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleCheckStatus = async (e) => {
    e.preventDefault();
    setStatusResult([]);
    setStatusError("");
    setIsCheckingStatus(true);

    const { data, error } = await supabase.rpc(
      "check_bookings_by_email",
      {
        p_email: statusEmail.trim(),
      }
    );

    setIsCheckingStatus(false);

    if (error) {
      console.error(error);
      setStatusError("Unable to check booking status. Please try again.");
      return;
    }

    if (!data || data.length === 0) {
      setStatusError("No bookings found for this email address.");
      return;
    }

    setStatusResult(data);
  };

  useEffect(() => {
    const fetchBookings = async () => {
      if (!adminUser) return;

      setBookingsLoading(true);

      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching bookings:", error.message);
      } else {
        setBookings(data);
      }

      setBookingsLoading(false);
    };

    fetchBookings();
  }, [adminUser]);

  // UPDATE BOOKING STATUS
  
const updateBookingStatus = async (bookingId, newStatus) => {
  const booking = bookings.find((item) => item.id === bookingId);

  const { data, error } = await supabase
    .from("bookings")
    .update({ status: newStatus })
    .eq("id", bookingId)
    .select()
    .maybeSingle();

  if (error) {
    console.error("Error updating booking:", error.message);
    alert(`Failed to update booking: ${error.message}`);
    return;
  }

  if (!data) {
    alert("No booking was updated. Please refresh and try again.");
    return;
  }

  setBookings((previousBookings) =>
    previousBookings.map((item) =>
      item.id === bookingId ? { ...item, status: newStatus } : item
    )
  );

  if (booking && (newStatus === "Approved" || newStatus === "Rejected")) {
    const emailMessage =
      newStatus === "Approved"
        ? "Your booking has been APPROVED. We look forward to welcoming you!"
        : "Your booking has been REJECTED. We sincerely apologize for the inconvenience.";

    try {
      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID,
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
        {
          email: booking.email,
          guest_name: booking.guest_name,
          room_type: booking.room_type,
          check_in: booking.check_in,
          check_out: booking.check_out,
          guests: booking.guests,
          message: emailMessage,
        },
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY
      );

      alert(`Booking ${newStatus.toLowerCase()} and notification email sent!`);
    } catch (emailError) {
      console.error("Email error:", emailError);
      alert(`Booking ${newStatus.toLowerCase()}, but email could not be sent.`);
    }
  } else {
    alert(`Booking ${newStatus.toLowerCase()} successfully!`);
  }
};


  // BOOKING FORM STATES
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("1 Guest");
  const [bookingMessage, setBookingMessage] = useState("");
  const [guestName, setGuestName] = useState("");
  const [statusEmail, setStatusEmail] = useState("");
  const [statusResult, setStatusResult] = useState([]);
  const [statusError, setStatusError] = useState("");
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roomType, setRoomType] = useState("Deluxe Room");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  const checkRoomAvailability = async () => {
  if (!checkIn || !checkOut) {
    setAvailabilityMessage("Please select check-in and check-out dates.");
    setAvailableRooms(null);
    return;
  }

  if (checkOut <= checkIn) {
    setAvailabilityMessage("Check-out must be after check-in.");
    setAvailableRooms(null);
    return;
  }

  setIsCheckingAvailability(true);
  setAvailabilityMessage("");
  setAvailabilityError("");
  setAvailableRooms(null);

  try {
    const { data, error } = await supabase.rpc(
      "check_room_availability",
      {
        p_room_type: roomType,
        p_check_in: checkIn,
        p_check_out: checkOut,
      }
    );

    if (error) {
      throw error;
    }

    setAvailableRooms(data);
  } catch (error) {
    console.error("Availability check error:", error.message);
    setAvailabilityError("Unable to check room availability.");
  } finally {
    setIsCheckingAvailability(false);
  }
};

  // SUBMIT BOOKING
  const handleBooking = async () => {
    if (!guestName.trim() || !email.trim() || !phone.trim()) {
      setBookingMessage("Please enter your name, email and phone number.");
      return;
    }

    if (!checkIn || !checkOut) {
      setBookingMessage("Please select both check-in and check-out dates.");
      return;
    }

    if (checkIn < today) {
      setBookingMessage("Check-in date cannot be in the past.");
      return;
    }

    if (checkOut <= checkIn) {
      setBookingMessage("Check-out must be after check-in.");
      return;
    }

    const guestCount = Number.parseInt(guests, 10);

    setIsSubmitting(true);
    setBookingMessage("");

    const { error } = await supabase
      .from("bookings")
      .insert([
        {
          guest_name: guestName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          room_type: roomType,
          check_in: checkIn,
          check_out: checkOut,
          guests: guestCount,
          status: "Pending",
        },
      ]);

    setIsSubmitting(false);

    if (error) {
      console.error(
        "Booking error:",
        error.message,
        error.details,
        error.hint,
        error.code
      );

      setBookingMessage("Booking could not be submitted. Please try again.");
      return;
    }

    setBookingMessage("Your booking request has been submitted successfully!");

    setGuestName("");
    setEmail("");
    setPhone("");
    setCheckIn("");
    setCheckOut("");
    setGuests("1 Guest");
    setRoomType("Deluxe Room");
  };

  // ADMIN DASHBOARD
  if (window.location.pathname === "/admin") {
    if (!adminChecked) {
      return <p>Loading...</p>;
    }

    if (!adminUser) {
      return <AdminLogin onLogin={setAdminUser} />;
    }

    return (
      <div className="admin-dashboard">
        <h1>Grand Horizon Hotel</h1>
        <h2>Administrator Dashboard</h2>

        <div className="stats-container">
          <div className="stat-card">
            <h3>Total Bookings</h3>
            <p>{totalBookings}</p>
          </div>

          <div className="stat-card">
            <h3>Pending Bookings</h3>
            <p>{pendingBookings}</p>
          </div>

          <div className="stat-card">
            <h3>Approved Bookings</h3>
            <p>{approvedBookings}</p>
          </div>

          <div className="stat-card">
            <h3>Rejected Bookings</h3>
            <p>{rejectedBookings}</p>
          </div>
        </div>

        <p>Welcome, {adminUser.email}</p>

        <button
          onClick={async () => {
            await supabase.auth.signOut();
            setAdminUser(null);
          }}
        >
          Logout
        </button>

        <div className="dashboard-summary">
          <div className="summary-card total">
            <h3>Total Bookings</h3>
            <p>{totalBookings}</p>
          </div>

          <div className="summary-card pending">
            <h3>Pending</h3>
            <p>{pendingBookings}</p>
          </div>

          <div className="summary-card approved">
            <h3>Approved</h3>
            <p>{approvedBookings}</p>
          </div>

          <div className="summary-card rejected">
            <h3>Rejected</h3>
            <p>{rejectedBookings}</p>
          </div>
        </div>

        <h2>Booking Requests</h2>
        <input
          type="text"
          placeholder="Search by guest name or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="booking-search"
        />

        {bookingsLoading ? (
          <p>Loading bookings...</p>
        ) : filteredBookings.length === 0 ? (
          <p>No booking requests found.</p>
        ) : (
          <div className="booking-list">
            {filteredBookings.map((booking) => (
              <div className="booking-card" key={booking.id}>
                <h3>{booking.guest_name}</h3>

                <p>
                  <strong>Email:</strong> {booking.email}
                </p>

                <p>
                  <strong>Phone:</strong> {booking.phone}
                </p>

                <p>
                  <strong>Room:</strong> {booking.room_type}
                </p>

                <p>
                  <strong>Check-in:</strong> {booking.check_in}
                </p>

                <p>
                  <strong>Check-out:</strong> {booking.check_out}
                </p>

                <p>
                  <strong>Guests:</strong> {booking.guests}
                </p>

                <p>
                  <strong>Status:</strong>{" "}
                  <span className={`booking-status ${booking.status.toLowerCase()}`}>
                    {booking.status}
                  </span>
                </p>

                <p>
                  <strong>Submitted:</strong> {booking.created_at}
                </p>

                {booking.status === "Pending" && (
                  <div className="booking-actions">
                    <button
                      onClick={() =>
                        updateBookingStatus(booking.id, "Approved")
                      }
                    >
                      Approve
                    </button>

                    <button
                      onClick={() =>
                        updateBookingStatus(booking.id, "Rejected")
                      }
                    >
                      Reject
                    </button>

                    <button
                      className="view-details-btn"
                      onClick={() =>
                        alert(
                          `Guest: ${booking.guest_name}\nEmail: ${booking.email}\nPhone: ${booking.phone}\nRoom: ${booking.room_type}\nCheck-in: ${booking.check_in}\nCheck-out: ${booking.check_out}\nGuests: ${booking.guests}`
                        )
                      }
                    >
                      View Details
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // HOTEL WEBSITE
  return (
    <div className="hotel-website">
      <header className="navbar">
        <div className="logo">
          <span className="logo-icon">✦</span>
          <div>
            <h2>GRAND HORIZON</h2>
            <span className="logo-subtitle">HOTEL & RESORT</span>
          </div>
        </div>

        <nav>
          <a href="#home">Home</a>
          <a href="#rooms">Rooms</a>
          <a href="#about">About</a>
          <a href="#facilities">Facilities</a>
          <a href="#gallery">Gallery</a>
          <a href="#contact">Contact</a>
          <a href="#check-booking">Check Booking Status</a>
        </nav>

        <a href="#booking" className="nav-book">
          Book Now
        </a>
      </header>
            {/* ROOMS SECTION */}
      <section className="rooms-section" id="rooms">
        <div className="rooms-heading">
          <p className="section-label">ACCOMMODATION</p>
          <h2>Our Rooms & Suites</h2>
          <p>
            Discover exceptional comfort and timeless elegance.
            Choose the perfect room for your stay.
          </p>
        </div>

        <div className="rooms-container">
          <div className="room-card">
            <img
              src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80"
              alt="Deluxe hotel room"
            />

            <div className="room-info">
              <h3>Deluxe Room</h3>
              <p>
                A beautifully designed room offering comfort,
                relaxation and elegant interiors.
              </p>

              <div className="room-bottom">
                <span className="room-price">
                  $120 <small>/ night</small>
                </span>
                <a href="#booking" className="room-button">
                  Book Now
                </a>
              </div>
            </div>
          </div>

          <div className="room-card">
            <img
              src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=900&q=80"
              alt="Executive hotel suite"
            />

            <div className="room-info">
              <h3>Executive Suite</h3>
              <p>
                Experience extra space, refined comfort and
                premium amenities.
              </p>

              <div className="room-bottom">
                <span className="room-price">
                  $220 <small>/ night</small>
                </span>
                <a href="#booking" className="room-button">
                  Book Now
                </a>
              </div>
            </div>
          </div>

          <div className="room-card">
            <img
              src="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=900&q=80"
              alt="Presidential luxury suite"
            />

            <div className="room-info">
              <h3>Presidential Suite</h3>
              <p>
                The ultimate luxury experience with sophistication
                and extraordinary comfort.
              </p>

              <div className="room-bottom">
                <span className="room-price">
                  $350 <small>/ night</small>
                </span>
                <a href="#booking" className="room-button">
                  Book Now
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FACILITIES SECTION */}
      <section className="facilities-section" id="facilities">
        <div className="facilities-heading">
          <p className="section-label">EXPERIENCE MORE</p>
          <h2>Our Facilities & Amenities</h2>
          <p>
            Enjoy exceptional services and world-class facilities
            designed to make every moment memorable.
          </p>
        </div>

        <div className="facilities-container">
          <div className="facility-card">
            <div className="facility-icon">🏊</div>
            <h3>Swimming Pool</h3>
            <p>
              Relax and unwind in our beautiful swimming pool
              surrounded by a peaceful atmosphere.
            </p>
          </div>

          <div className="facility-card">
            <div className="facility-icon">🍽️</div>
            <h3>Fine Dining</h3>
            <p>
              Enjoy delicious meals prepared by our professional
              chefs using fresh ingredients.
            </p>
          </div>

          <div className="facility-card">
            <div className="facility-icon">💆</div>
            <h3>Luxury Spa</h3>
            <p>
              Refresh your body and mind with our relaxing
              spa treatments and wellness services.
            </p>
          </div>

          <div className="facility-card">
            <div className="facility-icon">🏋️</div>
            <h3>Fitness Centre</h3>
            <p>
              Stay active with our modern gym equipment
              and comfortable workout environment.
            </p>
          </div>

          <div className="facility-card">
            <div className="facility-icon">💼</div>
            <h3>Conference Rooms</h3>
            <p>
              Host successful meetings and events in our
              elegant and fully equipped conference spaces.
            </p>
          </div>

          <div className="facility-card">
            <div className="facility-icon">📶</div>
            <h3>Free Wi-Fi</h3>
            <p>
              Stay connected with complimentary high-speed
              internet throughout the hotel.
            </p>
          </div>
        </div>
      </section>

      {/* PHOTO GALLERY SECTION */}
      <section className="gallery-section" id="gallery">
        <div className="gallery-heading">
          <p className="section-label">OUR GALLERY</p>
          <h2>Discover Our Beautiful Spaces</h2>
          <p>
            Take a glimpse into the luxury, comfort and
            unforgettable experiences waiting for you.
          </p>
        </div>

        <div className="gallery-container">
          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1566073771259-6a8506099945?w=900"
              alt="Luxury hotel exterior"
            />
          </div>

          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=900"
              alt="Beautiful hotel swimming pool"
            />
          </div>

          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=900"
              alt="Luxury hotel bedroom"
            />
          </div>

          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=900"
              alt="Elegant hotel restaurant"
            />
          </div>

          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=900"
              alt="Elegant hotel lounge"
            />
          </div>

          <div className="gallery-item">
            <img
              src="https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=900"
              alt="Luxury resort"
            />
          </div>
        </div>
      </section>
            {/* CONTACT SECTION */}
      <section className="contact-section" id="contact">
        <div className="contact-heading">
          <p className="section-label">GET IN TOUCH</p>
          <h2>We Would Love to Hear From You</h2>
          <p>
            Have a question or need assistance? Send us a message
            and our team will be happy to help.
          </p>
        </div>

        <div className="contact-container">
          <div className="contact-info">
            <h3>Contact Information</h3>
            <p>We are always ready to assist you with your stay.</p>

            <div className="contact-detail">
              <span>📍</span>
              <div>
                <h4>Our Location</h4>
                <p>Your hotel address goes here</p>
              </div>
            </div>

            <div className="contact-detail">
              <span>📞</span>
              <div>
                <h4>Phone Number</h4>
                <p>+254 700 000 000</p>
              </div>
            </div>

            <div className="contact-detail">
              <span>✉️</span>
              <div>
                <h4>Email Address</h4>
                <p>info@grandhorizonhotel.com</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HERO SECTION */}
      <section className="hero" id="home">
        <div className="hero-content">
          <p className="hero-label">WELCOME TO GRAND HORIZON</p>

          <h1>
            Experience Luxury.
            <br />
            <span>Discover Serenity.</span>
          </h1>

          <p className="hero-description">
            Where elegance meets comfort. Experience exceptional
            hospitality and unforgettable moments.
          </p>

          <div className="hero-buttons">
            <a href="#rooms" className="gold-button">
              Explore Our Rooms
            </a>

            <a href="#about" className="outline-button">
              Discover More
            </a>
          </div>
        </div>
      </section>

      {/* BOOKING SECTION */}
      <section className="booking-section" id="booking">
        <div className="booking-item">
          <label>FULL NAME</label>
          <input
            type="text"
            placeholder="Enter your full name"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />
        </div>

        <div className="booking-item">
          <label>EMAIL ADDRESS</label>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="booking-item">
          <label>PHONE NUMBER</label>
          <input
            type="tel"
            placeholder="Enter your phone number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="booking-item">
          <label>ROOM TYPE</label>
          <select
            value={roomType}
            onChange={(e) => setRoomType(e.target.value)}
          >
            <option>Deluxe Room</option>
            <option>Executive Suite</option>
            <option>Presidential Suite</option>
          </select>
        </div>

        <div className="booking-item">
          <label>CHECK IN</label>
          <input
            type="date"
            min={today}
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
          />
        </div>

        <div className="booking-item">
          <label>CHECK OUT</label>
          <input
            type="date"
            min={
              checkIn
                ? new Date(new Date(checkIn).getTime() + 86400000)
                    .toISOString()
                    .split("T")[0]
                : today
            }
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
          />
        </div>
        
        <div className="booking-item">
  <button
    type="button"
    className="booking-button"
    onClick={checkRoomAvailability}
    disabled={isCheckingAvailability}
  >
    {isCheckingAvailability
      ? "Checking Availability..."
      : "Check Room Availability"}
  </button>

  {availableRooms !== null && (
    <p className="booking-message">
      {availableRooms > 0
        ? `${availableRooms} ${roomType}(s) available for your selected dates.`
        : "No rooms available for these dates."}
    </p>
  )}

  {availabilityError && (
    <p className="booking-message" role="alert">
      {availabilityError}
    </p>
  )}

  {availabilityMessage && (
    <p className="booking-message">
      {availabilityMessage}
    </p>
  )}
</div>
        <div className="booking-item">
          <label>GUESTS</label>
          <select
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
          >
            <option>1 Guest</option>
            <option>2 Guests</option>
            <option>3 Guests</option>
            <option>4 Guests</option>
            <option>5+ Guests</option>
          </select>
        </div>

        <button
  className="booking-button"
  onClick={handleBooking}
  disabled={
    isSubmitting ||
    availableRooms === null ||
    availableRooms === 0
  }
>
  {isSubmitting
    ? "Submitting..."
    : availableRooms === null
    ? "Check Availability First"
    : availableRooms === 0
    ? "No Rooms Available"
    : "Submit Booking"}
</button>

        {bookingMessage && (
          <p className="booking-message" role="status">
            {bookingMessage}
          </p>
        )}
      </section>
            {/* CHECK BOOKING STATUS */}
      <section id="check-booking" className="booking-section">
        <h2>Check Your Booking Status</h2>
        <p>Enter the email address you used when making your booking.</p>

        <form onSubmit={handleCheckStatus}>
          <input
            type="email"
            placeholder="Enter your email address"
            value={statusEmail}
            onChange={(e) => setStatusEmail(e.target.value)}
            required
          />

          <button type="submit" disabled={isCheckingStatus}>
            {isCheckingStatus ? "Checking..." : "Check Status"}
          </button>
        </form>

        {statusError && (
          <p className="booking-message" role="alert">
            {statusError}
          </p>
        )}

        {statusResult.length > 0 && (
          <div className="booking-list">
            {statusResult.map((booking, index) => (
              <div
                className="booking-card"
                key={`${booking.created_at}-${index}`}
              >
                <h3>{booking.room_type}</h3>

                <p>
                  <strong>Check-in:</strong> {booking.check_in}
                </p>

                <p>
                  <strong>Check-out:</strong> {booking.check_out}
                </p>

                <p>
                  <strong>Status:</strong>{" "}
                  <span
                    className={`booking-status ${booking.status.toLowerCase()}`}
                  >
                    {booking.status}
                  </span>
                </p>

                <p>
                  <strong>Booking submitted:</strong> {booking.created_at}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ABOUT SECTION */}
      <section className="welcome-section" id="about">
        <p className="section-label">THE GRAND EXPERIENCE</p>
        <h2>Welcome to Grand Horizon Hotel</h2>
        <p>
          Discover a world of comfort, elegance and exceptional
          hospitality. At Grand Horizon Hotel, every stay is
          thoughtfully designed to create unforgettable memories.
        </p>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-container">
          <div className="footer-brand">
            <h2>GRAND HORIZON</h2>
            <span>HOTEL & RESORT</span>
            <p>
              Experience luxury, comfort and exceptional hospitality.
              Your perfect escape begins here.
            </p>
          </div>

          <div className="footer-links">
            <h3>Quick Links</h3>
            <a href="#home">Home</a>
            <a href="#rooms">Our Rooms</a>
            <a href="#facilities">Facilities</a>
            <a href="#gallery">Gallery</a>
            <a href="#contact">Contact Us</a>
          </div>

          <div className="footer-contact">
            <h3>Contact Us</h3>
            <p>📍 Your Hotel Address</p>
            <p>📞 +254 700 000 000</p>
            <p>✉️ info@grandhorizonhotel.com</p>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            © 2026 Grand Horizon Hotel. All Rights Reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;