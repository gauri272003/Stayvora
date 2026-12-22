const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync");
const { isLoggedIn, validateBooking } = require("../middleware.js");
const bookingController = require("../controllers/bookings.js");

// Create a booking for a listing
router.post(
    "/listings/:id/bookings",
    isLoggedIn("Please log in to book this stay."),
    validateBooking,
    wrapAsync(bookingController.createBooking)
);

// The logged-in user's bookings (as a guest)
router.get("/bookings", isLoggedIn("Please log in to see your bookings."), wrapAsync(bookingController.myBookings));

// Cancel a booking (guest, listing host or admin)
router.put(
    "/bookings/:bookingId/cancel",
    isLoggedIn("Please log in to manage bookings."),
    wrapAsync(bookingController.cancelBooking)
);

module.exports = router;
