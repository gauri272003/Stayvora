// Give every listing without a category one guessed from its title/description.
// The app also does this automatically on startup (see app.js).
// Usage: node init/assignCategories.js            (uses ATLASDB_URL from .env)
//        node init/assignCategories.js --dry-run  (only prints what would change)
require("dotenv").config();
const mongoose = require("mongoose");
const { assignMissingCategories } = require("./categorize.js");

const dryRun = process.argv.includes("--dry-run");
const dbUrl = process.env.ATLASDB_URL || "mongodb://127.0.0.1:27017/yatrabnb";

(async () => {
    await mongoose.connect(dbUrl);
    const { checked, updated } = await assignMissingCategories({ dryRun, log: console.log });
    console.log(`${dryRun ? "Would update" : "Updated"} ${updated} of ${checked} listings without a category.`);
    await mongoose.disconnect();
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
