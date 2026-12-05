import tournesolLogo from "../assets/partners/tournesol.svg";
import dataforgoodLogo from "../assets/partners/dataforgood.svg";

export const partners = [
  {
    id: "tournesol",
    name: "Tournesol",
    url: "https://tournesol.app",
    logo: tournesolLogo,
    logoIncludesName: false,
    socials: [
      { network: "bluesky", url: "#" },   // TODO : URL du compte
      { network: "linkedin", url: "#" },  // TODO
      { network: "youtube", url: "#" },   // TODO
    ],
  },
  {
    id: "dataforgood",
    name: "Data for Good",
    url: "https://dataforgood.fr",
    logo: dataforgoodLogo,
    logoIncludesName: true,
    socials: [
      { network: "bluesky", url: "#" },   // TODO
      { network: "linkedin", url: "#" },  // TODO
      { network: "instagram", url: "#" }, // TODO
    ],
  },
];