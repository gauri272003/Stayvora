const Listing = require("../models/listing");
const Booking = require("../models/booking");
const ExpressError = require("../utils/ExpressError.js");
const { listingSchema } = require("../schema.js");
const categories = require("../utils/categories.js");

const mongoose = require("mongoose");

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SORTS = {
    newest: "Newest",
    price_asc: "Price: low to high",
    price_desc: "Price: high to low",
    rating: "Top rated",
    trending: "Most reviewed",
};

// Average rating and review count for each listing (reviews must be populated).
const withRatings = (listings) =>
    listings.map((l) => {
        const ratings = (l.reviews || []).map((r) => r.rating).filter(Boolean);
        const avgRating = ratings.length
            ? ratings.reduce((a, b) => a + b, 0) / ratings.length
            : 0;
        return Object.assign(l, { avgRating, reviewCount: ratings.length });
    });

module.exports.index = async (req, res) => {
    const q = (req.query.q || "").trim();
    const category = categories.some((c) => c.name === req.query.category)
        ? req.query.category
        : "";
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : null;
    const sort = SORTS[req.query.sort] ? req.query.sort : "newest";

    const filter = {};
    if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        filter.$or = [{ title: rx }, { location: rx }, { country: rx }, { description: rx }];
    }
    if (category) filter.category = category;
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
        filter.price = {};
        if (Number.isFinite(minPrice)) filter.price.$gte = minPrice;
        if (Number.isFinite(maxPrice)) filter.price.$lte = maxPrice;
    }

    let query = Listing.find(filter).populate({ path: "reviews", select: "rating" }).lean();
    if (sort === "price_asc") query = query.sort({ price: 1 });
    else if (sort === "price_desc") query = query.sort({ price: -1 });
    else query = query.sort({ _id: -1 });

    let allListings = withRatings(await query);
    if (sort === "rating") {
        allListings.sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount);
    } else if (sort === "trending") {
        allListings.sort((a, b) => b.reviewCount - a.reviewCount || b.avgRating - a.avgRating);
    }

    const wishlistIds = req.user ? (req.user.wishlist || []).map(String) : [];

    res.render("listings/index.ejs", {
        allListings,
        categories,
        sorts: SORTS,
        filters: { q, category, minPrice, maxPrice, sort },
        wishlistIds,
    });
};

module.exports.myListings = async (req, res) => {
    const listings = withRatings(
        await Listing.find({ owner: req.user._id })
            .populate({ path: "reviews", select: "rating" })
            .sort({ _id: -1 })
            .lean()
    );
    const counts = await Booking.aggregate([
        { $match: { listing: { $in: listings.map((l) => l._id) }, status: "confirmed" } },
        { $group: { _id: "$listing", count: { $sum: 1 } } },
    ]);
    const bookingCounts = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    res.render("listings/mine.ejs", { listings, bookingCounts });
};

module.exports.renderNewForm = (req, res) =>{
    res.render("listings/new.ejs", { categories });
};

module.exports.showListing = async (req, res) => {
    const { id } = req.params;
    const sort = req.query.sort || "newest";
    const filterRating = req.query.rating || ''; // Get rating from query
  
    let sortOption;
    switch (sort) {
      case "oldest":
        sortOption = { createdAt: 1 };
        break;
      case "most_liked":
        sortOption = { likes: -1 };
        break;
      case "newest":
      default:
        sortOption = { createdAt: -1 };
        break;
    }
  
    const listing = await Listing.findById(id)
      .populate({
        path: "reviews",
        populate: { path: "author" },
        match: filterRating ? { rating: parseInt(filterRating) } : {}, // Apply filter
        options: { sort: sortOption },
      })
      .populate("owner");
  
    if (!listing) {
      req.flash("error", "Oops! The listing does not exist.");
      return res.redirect("/listings");
    }
  
    // Upcoming confirmed bookings, so the booking form can show unavailable dates.
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const bookedRanges = (
      await Booking.find({ listing: listing._id, status: "confirmed", checkOut: { $gt: today } })
        .sort({ checkIn: 1 })
        .select("checkIn checkOut")
        .lean()
    ).map((b) => ({
      checkIn: b.checkIn.toISOString().slice(0, 10),
      checkOut: b.checkOut.toISOString().slice(0, 10),
    }));

    const inWishlist = !!(req.user && (req.user.wishlist || []).some((w) => w.equals(listing._id)));

    res.render("listings/show", { listing, sort, filterRating, currUser: req.user, bookedRanges, inWishlist });
  };
  


module.exports.createListing = async (req, res, next) => {
    // Check if listing data is present
    if (!req.body.listing) {
       
        return res.status(400).render("error", {
            err: { message: "Send valid data for listings" }
        });
    }

    // Ensure image is uploaded
    if (!req.file) {
        
        return res.status(400).render("error", {
            err: { message: "Image is required." }
        });
    }

    
    // Extract values
    const { title, description, price, country, location, category } = req.body.listing;
    const imageUrl = req.file.path;  // Cloudinary URL
    const imageFilename = req.file.filename;  // Cloudinary filename (public ID)

    // Validate the other fields
    if (!title || !description || !price || !country || !location) {
       
        return res.status(400).render("error", {
            err: { message: "All fields are required: Title, Description, Price, Country, and Location." }
        });
    }

   
    // Create new listing object
    const newListing = new Listing({
        title,
        description,
        price,
        country,
        location,
        category: category || undefined,
        image: { url: imageUrl, filename: imageFilename },  // Store image URL and filename
        owner: req.user._id
    });

    // Save the new listing to MongoDB
    await newListing.save();

    // Fetch the saved listing to verify data was stored correctly
    const savedListing = await Listing.findById(newListing._id);
    
    // Send success message and redirect
    req.flash("success", "Your listing has been successfully created!");
    res.redirect("/listings");
};



module.exports.renerEditForm = async (req, res) =>{
    
    let {id} = req.params;
    id = id.trim();
    const listing = await Listing.findById(id);
    if(!listing){
        req.flash("error", "Oops! The listing does not exist.");
        return res.redirect("/listings");
     }
     const lowResUrl = listing.image.url.replace('/upload/', '/upload/q_50/');

    res.render("listings/edit.ejs", {listing, categories});
};

module.exports.updateListing = async (req, res) => {
    let { id } = req.params;

  
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).render("listings/edit.ejs", { listing: {}, error: "Invalid Listing ID!" });
    }

    const existingListing = await Listing.findById(id);
    if (!existingListing) {
        return res.status(404).render("listings/edit.ejs", { listing: {}, error: "Listing not found!" });
    }

    if (!req.body.listing) {
        return res.status(400).render("listings/edit.ejs", { listing: existingListing, error: "No data provided!" });
    }

    let { listing } = req.body;
    const requiredFields = ["title", "description"];
    for (let field of requiredFields) {
        if (listing[field] !== undefined && listing[field].trim() === "") {
            return res.status(400).render("listings/edit.ejs", { listing: existingListing, error: `${field} cannot be empty!` });
        }
    }

    // ✅ Construct update data
    let updateData = {};
    if (listing.title) updateData.title = listing.title.trim();
    if (listing.description) updateData.description = listing.description.trim();
    if (listing.price) updateData.price = listing.price;
    if (listing.country) updateData.country = listing.country;
    if (listing.location) updateData.location = listing.location;
    if (listing.category !== undefined) {
        if (listing.category) updateData.category = listing.category;
        else updateData.$unset = { category: 1 };
    }

    // ✅ If a new image is uploaded, update image field
    if (req.file) {
        updateData.image = {
            url: req.file.path,
            filename: req.file.filename
        };
    }

    

    const updatedListing = await Listing.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });

    if (!updatedListing) {
        return res.status(404).render("listings/edit.ejs", { listing: existingListing, error: "Listing not found after update!" });
    }

   
    req.flash("success", "Listing updated successfully!");
    res.redirect(`/listings/${id}?success=Listing updated successfully!`);
};


module.exports.destroyListing = async (req, res) =>{
    let { id } = req.params;
    let deletedListing = await Listing.findByIdAndDelete(id);
    console.log(deletedListing);
    req.flash("success", "Listing Deleted!");
    res.redirect("/listings");
};