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
  },
  "svb": {
    "by": "Suiren2022",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Silicon_Valley_Bank_in_Palo_Alto,_CA_(2400_Hanover_St)_-_1.jpg"
  },
  "bank-of-japan": {
    "by": "Suicasmo",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Bank_of_Japan_20190223.jpg"
  },
  "bank-of-england": {
    "by": "Can Pac Swire",
    "license": "CC BY-SA 2.0",
    "url": "https://commons.wikimedia.org/wiki/File:Destination-_Bank_of_England.jpg"
  },
  "supermarket": {
    "by": "Nielsoncaetanosalmeron",
    "license": "CC BY 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Publix_Super_Market_at_MetroWest_Village_-_at_night_(2026).jpg"
  },
  "hudson-yards": {
    "by": "Oleg Yunakov",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Hudson_Yards_neighborhood_skyline_viewed_across_the_river.jpg"
  },
  "nvidia-hq": {
    "by": "Coolcaesar",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:NVIDIA_Headquarters.jpg"
  },
  "lme": {
    "by": "Mark Hoogenboom",
    "license": "CC BY 2.0",
    "url": "https://commons.wikimedia.org/wiki/File:10_Finsbury_Square,_London.jpg"
  },
  "canary-wharf": {
    "by": "Acabashi",
    "license": "CC BY-SA 4.0",
    "url": "https://commons.wikimedia.org/wiki/File:Skyline_towards_Canary_Wharf.jpg"
  },
  "nyse": {
    "by": "Edgar Jim\u00e9nez from Porto, Portugal",
    "license": "CC BY-SA 2.0",
    "url": "https://commons.wikimedia.org/wiki/File:Is_there_a_new_way_on_Wall_Street%3F_(8235905065).jpg"
  },
  "boardroom-dark": {
    "by": "Scott Webb",
    "license": "CC0",
    "url": "https://www.rawpixel.com/image/430777/free-photo-image-conference-room-meeting-business-people"
  },
  "meeting-laptops": {
    "by": "Direct Media",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/business-people-IDYMLGDH3I"
  },
  "presentation": {
    "by": "Matt Moloney",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/office-graph-3PLFDQQZ5M"
  },
  "open-office": {
    "by": "Helena Lopes",
    "license": "CC0",
    "url": "https://stocksnap.io/photo/woman-working-8LHTBAZW32"
  }
};

export const credit = (src?: string) => { const k = src?.match(/\/photos\/([\w-]+)\.jpg/)?.[1]; const c = k ? PHOTOS[k] : undefined; return c ? `Photo: ${c.by}, ${c.license}` : ""; };
export const creditUrl = (src?: string) => { const k = src?.match(/\/photos\/([\w-]+)\.jpg/)?.[1]; return k ? PHOTOS[k]?.url : undefined; };
