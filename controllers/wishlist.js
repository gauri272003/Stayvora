const mongoose = require("mongoose");
const User = require("../models/user.js");
const Listing = require("../models/listing.js");

// Only redirect back to a path on this site.
const safeBack = (req, fallback) => {
    const back = req.body && req.body.returnTo;
    // A single leading "/" and no backslashes: browsers treat "//" and "/\" as another site.
    return typeof back === "string" && /^\/(?![/\\])/.test(back) && !back.includes("\\") ? back : fallback;
};

module.exports.toggle = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !(await Listing.exists({ _id: id }))) {
        req.flash("error", "Listing not found.");
        return res.redirect("/listings");
    }

    const saved = (req.user.wishlist || []).some((w) => w.equals(id));
    await User.findByIdAndUpdate(
        req.user._id,
        saved ? { $pull: { wishlist: id } } : { $addToSet: { wishlist: id } }
    );
    req.flash("success", saved ? "Removed from your wishlist." : "Saved to your wishlist.");
    res.redirect(safeBack(req, `/listings/${id}`));
};

module.exports.index = async (req, res) => {
    const user = await User.findById(req.user._id).populate("wishlist").lean();
    const listings = (user.wishlist || []).filter(Boolean);
    res.render("users/wishlist.ejs", { listings });
};
