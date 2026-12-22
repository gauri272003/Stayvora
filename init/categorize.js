// Guess a category for a listing from keywords in its title and description.
// Order matters: the first matching rule wins.
const RULES = [
    ["Castles", /\bcastle|palace|chateau/i],
    ["Treehouses", /tree ?house/i],
    ["Skiing", /\bski|chalet|snow/i],
    ["Arctic", /arctic|iceland|igloo|northern lights|lapland/i],
    ["Islands", /\bisland|maldives/i],
    ["Camping", /camp|tent|safari|glamp/i],
    ["Desert", /desert|dune|oasis/i],
    ["Farms", /\bfarm|vineyard|ranch|barn/i],
    ["Beachfront", /beach|ocean|seaside|coast|bungalow/i],
    ["Lakefront", /\blake/i],
    ["Cabins", /cabin|log\b|lodge/i],
    ["Historical Homes", /historic|heritage|canal house|brownstone|cottage/i],
    ["Luxe", /luxury|penthouse|villa|mansion/i],
    ["Mountains", /mountain|alps|hill|banff|retreat/i],
    ["Iconic Cities", /city|downtown|apartment|loft|tokyo|new york|paris|london|miami|amsterdam/i],
    ["Rooms", /\broom|studio/i],
];

function categorize(listing) {
    const text = `${listing.title || ""} ${listing.description || ""}`;
    const match = RULES.find(([, rx]) => rx.test(text));
    return match ? match[0] : undefined;
}

// Give every listing without a category one guessed from its text.
// Listings that already have a category are never changed.
async function assignMissingCategories({ dryRun = false, log = () => {} } = {}) {
    const Listing = require("../models/listing.js");
    const listings = await Listing.find({ $or: [{ category: { $exists: false } }, { category: null }] })
        .select("title description")
        .lean();
    let updated = 0;
    for (const listing of listings) {
        const category = categorize(listing);
        log(`  ${(category || "(no match)").padEnd(17)} ${listing.title}`);
        if (!category) continue;
        if (!dryRun) {
            await Listing.updateOne({ _id: listing._id, category: { $in: [null] } }, { $set: { category } });
        }
        updated++;
    }
    return { checked: listings.length, updated };
}

module.exports = categorize;
module.exports.categorize = categorize;
module.exports.assignMissingCategories = assignMissingCategories;
