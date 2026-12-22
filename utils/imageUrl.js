// Listing photos are stored at full camera size (often 5–7 MB each).
// These helpers ask Cloudinary / Unsplash for a copy sized for where the
// image is shown, in a modern format, so pages load fast and phones
// don't run out of memory while scrolling.

const SIZES = {
  card: "c_fill,w_700,h_700",   // listing cards (shown ~350px, 2x for sharp screens)
  thumb: "c_fill,w_400,h_300",  // small previews (bookings, edit page)
  full: "c_limit,w_1200",       // listing detail page, never cropped
};

const UNSPLASH_WIDTH = { card: 700, thumb: 400, full: 1200 };

function imageUrl(url, size = "card") {
  if (!url || typeof url !== "string") return "";
  const preset = SIZES[size] || SIZES.card;

  // Cloudinary: insert a transformation right after /image/upload/
  const marker = "/image/upload/";
  const at = url.indexOf(marker);
  if (url.includes("res.cloudinary.com") && at !== -1) {
    const rest = url.slice(at + marker.length);
    // Leave URLs that already carry a transformation alone
    if (/^[a-z]{1,3}_[^/]*\//.test(rest)) return url;
    return url.slice(0, at + marker.length) + `${preset},q_auto,f_auto/` + rest;
  }

  // Unsplash: set width, quality and format through query parameters
  if (url.includes("images.unsplash.com")) {
    try {
      const u = new URL(url);
      u.searchParams.set("w", String(UNSPLASH_WIDTH[size] || 700));
      u.searchParams.set("q", "70");
      u.searchParams.set("auto", "format");
      if (size !== "full") u.searchParams.set("fit", "crop");
      return u.toString();
    } catch (e) {
      return url;
    }
  }

  return url;
}

module.exports = imageUrl;
