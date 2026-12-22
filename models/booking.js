const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const bookingSchema = new Schema(
    {
        listing: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
        guest: { type: Schema.Types.ObjectId, ref: "User", required: true },
        checkIn: { type: Date, required: true },
        checkOut: { type: Date, required: true },
        guests: { type: Number, min: 1, max: 16, default: 1 },
        nights: { type: Number, required: true, min: 1 },
        pricePerNight: { type: Number, required: true, min: 0 },
        subtotal: { type: Number, required: true, min: 0 },
        tax: { type: Number, required: true, min: 0 },
        totalPrice: { type: Number, required: true, min: 0 },
        status: {
            type: String,
            enum: ["confirmed", "cancelled"],
            default: "confirmed",
        },
    },
    { timestamps: true }
);

// Confirmed bookings on a listing that overlap [checkIn, checkOut).
bookingSchema.statics.findOverlapping = function (listingId, checkIn, checkOut) {
    return this.find({
        listing: listingId,
        status: "confirmed",
        checkIn: { $lt: checkOut },
        checkOut: { $gt: checkIn },
    });
};

module.exports = mongoose.model("Booking", bookingSchema);
