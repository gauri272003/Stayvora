const Listing = require("../models/listing.js");
const Booking = require("../models/booking.js");

const todayUtc = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

module.exports.dashboard = async (req, res) => {
    const userId = req.user._id;
    const today = todayUtc();

    const myListingIds = (await Listing.find({ owner: userId }).select("_id").lean()).map((l) => l._id);

    const [upcomingTrips, hostBookings] = await Promise.all([
        Booking.find({ guest: userId, status: "confirmed", checkOut: { $gt: today } })
            .populate("listing", "title location country image")
            .sort({ checkIn: 1 })
            .lean(),
        Booking.find({ listing: { $in: myListingIds }, status: "confirmed", checkOut: { $gt: today } })
            .populate("listing", "title")
            .populate("guest", "username email")
            .sort({ checkIn: 1 })
            .lean(),
    ]);

    const earnings = (
        await Booking.aggregate([
            { $match: { listing: { $in: myListingIds }, status: "confirmed" } },
            { $group: { _id: null, total: { $sum: "$subtotal" } } },
        ])
    )[0];

    res.render("users/dashboard", {
        currUser: req.user,
        stats: {
            listings: myListingIds.length,
            upcomingTrips: upcomingTrips.length,
            hostBookings: hostBookings.length,
            wishlist: (req.user.wishlist || []).length,
            earnings: earnings ? earnings.total : 0,
        },
        upcomingTrips: upcomingTrips.slice(0, 5),
        hostBookings: hostBookings.slice(0, 10),
    });
};
