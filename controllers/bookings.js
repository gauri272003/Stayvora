const mongoose = require("mongoose");
const Booking = require("../models/booking.js");
const Listing = require("../models/listing.js");

const GST_RATE = 0.18;
const DAY_MS = 24 * 60 * 60 * 1000;

// Parse "YYYY-MM-DD" as a UTC date at midnight.
const toUtcDate = (value) => {
    const d = new Date(value);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

const todayUtc = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

const fmt = (d) => d.toISOString().slice(0, 10);

module.exports.createBooking = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        req.flash("error", "Listing not found.");
        return res.redirect("/listings");
    }
    const listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing not found.");
        return res.redirect("/listings");
    }
    if (listing.owner && listing.owner.equals(req.user._id)) {
        req.flash("error", "You can't book your own listing.");
        return res.redirect(`/listings/${id}`);
    }

    const checkIn = toUtcDate(req.body.booking.checkIn);
    const checkOut = toUtcDate(req.body.booking.checkOut);
    const guests = Number(req.body.booking.guests) || 1;

    if (checkIn < todayUtc()) {
        req.flash("error", "Check-in can't be in the past.");
        return res.redirect(`/listings/${id}#booking`);
    }
    const nights = Math.round((checkOut - checkIn) / DAY_MS);
    if (nights < 1) {
        req.flash("error", "Check-out must be after check-in.");
        return res.redirect(`/listings/${id}#booking`);
    }
    if (nights > 60) {
        req.flash("error", "Bookings can be at most 60 nights.");
        return res.redirect(`/listings/${id}#booking`);
    }

    const overlapping = await Booking.findOverlapping(listing._id, checkIn, checkOut);
    if (overlapping.length) {
        const b = overlapping[0];
        req.flash(
            "error",
            `Those dates aren't available. This stay is already booked from ${fmt(b.checkIn)} to ${fmt(b.checkOut)}.`
        );
        return res.redirect(`/listings/${id}#booking`);
    }

    const subtotal = listing.price * nights;
    const tax = Math.round(subtotal * GST_RATE);
    const booking = new Booking({
        listing: listing._id,
        guest: req.user._id,
        checkIn,
        checkOut,
        guests,
        nights,
        pricePerNight: listing.price,
        subtotal,
        tax,
        totalPrice: subtotal + tax,
    });
    await booking.save();

    req.flash(
        "success",
        `Booked! ${listing.title}, ${fmt(checkIn)} to ${fmt(checkOut)} (${nights} night${nights > 1 ? "s" : ""}).`
    );
    res.redirect("/bookings");
};

module.exports.myBookings = async (req, res) => {
    const bookings = await Booking.find({ guest: req.user._id })
        .populate("listing")
        .sort({ checkIn: -1 })
        .lean();
    const today = todayUtc();
    const upcoming = bookings.filter((b) => b.status === "confirmed" && b.checkOut > today);
    const past = bookings.filter((b) => b.status === "confirmed" && b.checkOut <= today);
    const cancelled = bookings.filter((b) => b.status === "cancelled");
    upcoming.sort((a, b) => a.checkIn - b.checkIn);
    res.render("bookings/index.ejs", { upcoming, past, cancelled, today });
};

module.exports.cancelBooking = async (req, res) => {
    const { bookingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
        req.flash("error", "Booking not found.");
        return res.redirect("/bookings");
    }
    const booking = await Booking.findById(bookingId).populate("listing", "owner");
    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/bookings");
    }

    const user = req.user;
    const isGuest = booking.guest.equals(user._id);
    const isHost = booking.listing && booking.listing.owner && booking.listing.owner.equals(user._id);
    const isAdmin = user.role === "admin";
    if (!isGuest && !isHost && !isAdmin) {
        req.flash("error", "You can't cancel this booking.");
        return res.redirect("/bookings");
    }
    if (booking.status === "cancelled") {
        req.flash("error", "This booking is already cancelled.");
        return res.redirect(isGuest ? "/bookings" : "/dashboard");
    }
    if (booking.checkIn <= todayUtc()) {
        req.flash("error", "Bookings can't be cancelled on or after the check-in date.");
        return res.redirect(isGuest ? "/bookings" : "/dashboard");
    }

    booking.status = "cancelled";
    await booking.save();
    req.flash("success", "Booking cancelled.");
    res.redirect(isGuest ? "/bookings" : "/dashboard");
};
