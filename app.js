if(process.env.NODE_ENV != "production"){
    require("dotenv").config()
}


const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const ExpressError = require("./utils/ExpressError.js");
const session = require("express-session");
const MongoStore = require('connect-mongo');
const flash = require("connect-flash");
const passport= require("passport");
const LocalStrategy = require("passport-local");
const User= require("./models/user.js");

  // Parses form data

const listingRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const userRouter = require("./routes/user.js");
const bookingRouter = require("./routes/booking.js");

const moment = require("moment");
app.locals.moment = moment;
app.locals.categories = require("./utils/categories.js");
app.locals.imageUrl = require("./utils/imageUrl.js");

// const MONGO_URL="mongodb://127.0.0.1:27017/yatrabnb";
const dbURL = process.env.ATLASDB_URL

main()
.then(async () =>{
    console.log("connected to db");
    // Fill in a category for listings that don't have one yet.
    try {
        const { assignMissingCategories } = require("./init/categorize.js");
        const { checked, updated } = await assignMissingCategories();
        if (checked) console.log(`categorised ${updated} of ${checked} listings without a category`);
    } catch (err) {
        console.log("could not assign listing categories:", err.message);
    }
})
.catch((err) =>{
    console.log(err);
});

async function main(){
    await mongoose.connect(dbURL)
}

app.set("view engine", "ejs");
app.set("views", path.join(__dirname,"views"));
app.use(express.urlencoded({extended: true}));
app.use(methodOverride("_method"));
app.engine('ejs', ejsMate);
app.use(express.static(path.join(__dirname,"/public"), { maxAge: "7d" }));
app.use(express.json());  // Parses JSON requests
app.use(express.urlencoded({ extended: true }));  // Parses form data

const store = MongoStore.create({
    mongoUrl:dbURL,
    crypto:{
        secret:process.env.SECRET,
    },
    touchAfter:24*3600,
})

store.on("error", ()=>{
    console.log("ERROR in MONGO SESSION STORE", err);
});

const sessionOptions={
    store,
    secret:process.env.SECRET,
    resave: false,
    saveUninitialized:true,
    cookie:{
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
        maxAge:  7 * 24 * 60 * 60 * 1000,
        httpOnly : true,
    }
};

// app.get("/", (req, res)=>{
//     res.send("Hi , i am root")
// });



app.use(session(sessionOptions));
app.use(flash());

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());



app.use((req, res, next)=>{
    res.locals.success=req.flash("success");
    res.locals.error=req.flash("error");
    res.locals.currUser=req.user;
    res.locals.searchQuery = typeof req.query.q === "string" ? req.query.q : "";
    next();
})




app.use("/listings", listingRouter);
app.use("/listings/:id/reviews", reviewRouter);
app.use("/", userRouter);
app.use("/", bookingRouter);

app.get('/privacy', (req, res) => {
  res.render('pages/privacy', { currUser: req.user });
});



app.get("/", (req, res) => {
    res.redirect("/listings");
});

app.all("*",(req, res, next)=>{
    next(new ExpressError(404,"Page Not Found!"));
})

app.use((err, req, res, next) => {
    let { statusCode = 500, message = "Something went wrong!" } = err;
    res.status(statusCode).render("error.ejs", { err });
});

app.listen(process.env.PORT || 8080, () => {
    console.log("server is listening to port 8080");
});