const express = require("express");
const router = express.Router();
const { isLoggedIn } = require('../middleware');


const wrapAsync = require("../utils/wrapAsync.js");
const passport = require("passport");
const { saveRedirectUrl } = require("../middleware.js");

const userController = require("../controllers/users.js");

router.route("/signup")
.get( userController.renderSignupForm)
.post( wrapAsync(userController.signup));

router.route("/login")
.get( userController.renderLoginForm)
.post( saveRedirectUrl, passport.authenticate("local", {
    failureRedirect: "/login", // Redirect here if authentication fails
    failureFlash: true,  // Flash error message on failure
}), userController.login);

// Profile Page
router.get('/profile', isLoggedIn(), (req, res) => {
    res.render('users/profile', { currUser: req.user });
});

const dashboardController = require("../controllers/dashboard.js");
const wishlistController = require("../controllers/wishlist.js");

// Dashboard Page
router.get('/dashboard', isLoggedIn(), wrapAsync(dashboardController.dashboard));

// Wishlist
router.get('/wishlist', isLoggedIn("Please log in to see your wishlist."), wrapAsync(wishlistController.index));
router.post('/listings/:id/wishlist', isLoggedIn("Please log in to save stays to your wishlist."), wrapAsync(wishlistController.toggle));

router.get("/logout", userController.logout);
module.exports=router;