// Credits for the stock photographs in public/photos. All are CC0 or CC BY / BY-SA, so credit is shown with each photo.
export const PHOTOS: Record<string, { by: string; license: string; url: string }> = {
  "rates-desk": {
    "by": "S.aderogba",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/w/index.php?curid=82528018"
  },
  "credit-committee": {
    "by": "Sherwin Torres",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/business-people-SMJLMCZMTN"
  },
  "mna-board": {
    "by": "Benjamin Child",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/office-work-FSU5SG0X4U"
  },
  "pe-ic": {
    "by": "Direct Media",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/business-people-DUXISHKTT3"
  },
  "research": {
    "by": "Startup Stock Photos",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/whiteboard-planning-NQQ2PJW1JM"
  },
  "fpa": {
    "by": "Kristin Hardwick",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/conference-room-KQNZJCQYZY"
  },
  "solar": {
    "by": "Wikideas1",
    "license": "CC0",
    "url": "https://commons.wikimedia.org/w/index.php?curid=141230010"
  },
  "swap-call": {
    "by": "Kristin Hardwick",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/browsing-smartphone-4FRH6CVQJI"
  },
  "valuation": {
    "by": "Direct Media",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/business-people-IS1XRUWYW4"
  },
  "fx-desk": {
    "by": "Amin",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Bloomberg_Terminal.jpg"
  },
  "energy": {
    "by": "Pi.1415926535",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Aerial_view_of_Whiting_Refinery,_October_2024.JPG"
  }
};

export const credit = (src?: string) => { const k = src?.match(/\/photos\/([\w-]+)\.jpg/)?.[1]; const c = k ? PHOTOS[k] : undefined; return c ? `Photo: ${c.by}, ${c.license}` : ""; };
export const creditUrl = (src?: string) => { const k = src?.match(/\/photos\/([\w-]+)\.jpg/)?.[1]; return k ? PHOTOS[k]?.url : undefined; };
