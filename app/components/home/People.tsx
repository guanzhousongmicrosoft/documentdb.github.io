import Image from "next/image";
import {
  documentdbGitHubForks,
  documentdbGitHubStars,
  documentdbTscMembers,
} from "../../services/projectStats";
import { withBasePath } from "../../services/sitePath";
import NavAnchor from "../NavAnchor";

type Logo = {
  name: string;
  src: string;
  /** Size of the image file, and the part of it that holds the mark */
  image: [width: number, height: number];
  mark: [x: number, y: number, width: number, height: number];
  /** Drawn height in px, chosen so the five look equally large */
  height: number;
  /** Clip that holds white lettering, which is redrawn in the ink colour */
  lettering?: string;
};

const organizations: Logo[] = [
  { name: "Microsoft", src: "/images/AzureLogo.png", image: [3000, 3000], mark: [125, 204, 2750, 2592], height: 48 },
  { name: "Amazon", src: "/images/AWS%20Logo.png", image: [1024, 1024], mark: [0, 256, 1024, 613], height: 45, lettering: "inset(0 0 41% 0)" },
  { name: "AB InBev", src: "/images/AB%20InBev%20transparent%20logo.png", image: [576, 225], mark: [18, 63, 543, 102], height: 28, lettering: "inset(0 0 0 21.5%)" },
  { name: "Rippling", src: "/images/Rippling%20Logo%20no%20background.png", image: [234, 215], mark: [24, 13, 184, 182], height: 46 },
  { name: "YugabyteDB", src: "/images/YugabyteLogo.png", image: [1224, 1115], mark: [0, 0, 1224, 1115], height: 42 },
];

const press = {
  register: { label: "The Register", href: "https://www.theregister.com/2025/01/27/microsoft_builds_open_source_document/" },
  phoronix: { label: "Phoronix", href: "https://www.phoronix.com/news/Microsoft-OpenSource-DocumentDB" },
  businessWire: { label: "Business Wire", href: "https://www.businesswire.com/news/home/20250520124276/en/YugabyteDB-Extends-Support-for-Document-Databases-With-Postgres-Extension-DocumentDB" },
  hackerNews: { label: "Hacker News", href: "https://news.ycombinator.com/item?id=42807210" },
};

/** Crops the file to its mark. The name is always printed next to it, so the image itself is decorative. */
function OrganizationLogo({ src, image, mark, height, lettering }: Logo) {
  const [x, y, markWidth, markHeight] = mark;
  const scale = height / markHeight;
  const placement = {
    width: image[0] * scale,
    height: image[1] * scale,
    left: -x * scale,
    top: -y * scale,
  };
  const url = `url("${withBasePath(src)}")`;
  return (
    <span className="relative block shrink-0 overflow-hidden" style={{ width: markWidth * scale, height }}>
      <Image src={withBasePath(src)} alt="" width={image[0]} height={image[1]} unoptimized className="absolute max-w-none" style={placement} />
      {lettering ? (
        <span
          className="absolute bg-ink"
          style={{ ...placement, clipPath: lettering, maskImage: url, WebkitMaskImage: url, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }}
        />
      ) : null}
    </span>
  );
}

export default function People() {
  return (
    <>
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <h2 className="t-title">Built in the open</h2>
        <p className="t-lead max-w-[38rem] lg:pt-1.5">
          DocumentDB is MIT licensed and part of the Linux Foundation. A technical steering committee of{" "}
          {documentdbTscMembers} people from the five organizations below guides it. It has{" "}
          {documentdbGitHubStars} stars and {documentdbGitHubForks} forks{" "}
          <NavAnchor link={{ label: "on GitHub", href: "https://github.com/documentdb/documentdb" }} className="link" />.
        </p>
      </div>

      {/* Logos of white lettering are masks, which browsers load at once unless their list is skipped */}
      <ul className="mt-12 grid [contain-intrinsic-size:auto_12rem] [content-visibility:auto] grid-cols-2 gap-x-4 gap-y-10 border-y border-rule py-10 sm:grid-cols-3 lg:mt-16 lg:flex lg:justify-between lg:py-12">
        {organizations.map((organization) => (
          <li key={organization.name}>
            <span className="flex h-12 items-center"><OrganizationLogo {...organization} /></span>
            <span className="mt-4 block text-ink-2">{organization.name}</span>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-pretty text-ink-2">
        Read about the project in <NavAnchor link={press.register} className="link" />,{" "}
        <NavAnchor link={press.phoronix} className="link" /> and <NavAnchor link={press.businessWire} className="link" />, or the
        discussion on <NavAnchor link={press.hackerNews} className="link" />.
      </p>
    </>
  );
}
