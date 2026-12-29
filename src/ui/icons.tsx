// Small inline SVG icons (24×24, drawn with currentColor) so no icon font is needed.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

export const make = (d: string | string[], fill = true) =>
  function Icon({ size = 20, ...rest }: P) {
    const paths = Array.isArray(d) ? d : [d];
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={fill ? "currentColor" : "none"}
        stroke={fill ? "none" : "currentColor"}
        strokeWidth={fill ? 0 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
      >
        {paths.map((p, i) => (
          <path key={i} d={p} />
        ))}
      </svg>
    );
  };

export const IPlay = make("M8 5.14v13.72a1 1 0 0 0 1.52.85l10.8-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z");
export const IPause = make(["M7 5h3.5v14H7z", "M13.5 5H17v14h-3.5z"]);
export const INext = make(["M5 5.5v13a1 1 0 0 0 1.55.83L16 13.2V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.8L6.55 4.67A1 1 0 0 0 5 5.5z"]);
export const IPrev = make(["M19 5.5v13a1 1 0 0 1-1.55.83L8 13.2V18a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v4.8l9.45-6.13A1 1 0 0 1 19 5.5z"]);
export const IShuffle = make(["M16 3h5v5", "M4 20 21 3", "M21 16v5h-5", "M15 15l6 6", "M4 4l5 5"], false);
export const IRepeat = make(["M17 2l4 4-4 4", "M3 11v-1a4 4 0 0 1 4-4h14", "M7 22l-4-4 4-4", "M21 13v1a4 4 0 0 1-4 4H3"], false);
export const IRepeatOne = make(["M17 2l4 4-4 4", "M3 11v-1a4 4 0 0 1 4-4h14", "M7 22l-4-4 4-4", "M21 13v1a4 4 0 0 1-4 4H3", "M11 10h1v4"], false);
export const IHeart = make("M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6z", false);
export const IHeartFill = make("M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6z");
export const IVolume = make(["M11 5 6 9H2v6h4l5 4z", "M15.5 8.5a5 5 0 0 1 0 7", "M19 5a10 10 0 0 1 0 14"], false);
export const IZen = make(["M12 19c-3-2-4-5-4-7.500 0-3 2-5.500 4-7.500 2 2 4 4.500 4 7.500 0 2.500-1 5.500-4 7.500z", "M12 19c-5 1-9-2-10-8 2.500 0 4.500.7 6 2", "M12 19c5 1 9-2 10-8-2.500 0-4.500.7-6 2"], false); // a lotus
export const IRain = make(["M7 15a4.5 4.5 0 1 1 1-8.9A5.5 5.5 0 0 1 18.500 8a3.600 3.600 0 0 1-.5 7", "M9 15l-1.500 4", "M13 14l-2 6", "M16.500 15l-1.500 4"], false);
export const IMute = make(["M11 5 6 9H2v6h4l5 4z", "M22 9l-6 6", "M16 9l6 6"], false);
export const IMini = make(["M3.5 5h17a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", "M12.5 12h5.5v3.5h-5.5z"], false);
export const IScene = make(["M3 5.5h18v13H3z", "M3 16l5-5 4 4 3-3 6 5", "M16.5 9.2v.01"], false);
export const ILyrics = make(["M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z", "M5.5 11a6.5 6.5 0 0 0 13 0", "M12 17.5V21"], false);
export const ITranslate = make(["M3 6h11", "M8.500 3.500V6", "M12 6c-1 4-4 7-8 8.500", "M6 9.500c1.500 2.500 3.500 4 6 5", "M12.500 20.500l4.250-10 4.250 10", "M14 17h5.500"], false);
export const IQueue = make(["M3 6h13", "M3 12h13", "M3 18h9", "M17 15l4 3-4 3z"], false);
export const IExpand = make(["M15 3h6v6", "M9 21H3v-6", "M21 3l-7 7", "M3 21l7-7"], false);
export const IDown = make("M6 9l6 6 6-6", false);
export const ISearch = make(["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.3-4.3"], false);
export const IHome = make(["M3 10.5 12 3l9 7.5", "M5 9.5V21h14V9.5"], false);
export const IPeople = make(["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M2.5 20c.4-3.6 3-5.500 6.500-5.500s6.100 1.900 6.500 5.500", "M16 4.300a3.500 3.500 0 0 1 0 6.400", "M18.500 14.900c1.700.9 2.700 2.600 3 5.100"], false);
export const IClock = make(["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"], false);
export const IGlobe = make(["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M3 12h18", "M12 3c5 5 5 13 0 18c-5-5-5-13 0-18z"], false);
export const IPalette = make(["M12 3a9 9 0 0 0 0 18c1.7 0 2-1.1 1.4-2.2-.7-1.3.1-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z", "M7.500 12h.01", "M10 8h.01", "M15 8h.01"], false);
export const IWave = make(["M4 10v4", "M8 6v12", "M12 9v6", "M16 4v16", "M20 10v4"], false);
export const ISliders = make(["M6 4v7", "M6 15v5", "M12 4v3", "M12 11v9", "M18 4v9", "M18 17v3", "M4 13h4", "M10 9h4", "M16 15h4"], false);
export const IHeadphones = make(["M4 15v-3a8 8 0 0 1 16 0v3", "M4 14h3v6H5a1 1 0 0 1-1-1z", "M20 14h-3v6h2a1 1 0 0 0 1-1z"], false);
export const IPaw = make(["M12 12c-3 0-5.500 3-5.500 5.500 0 2.500 3 2.500 5.500 1.500 2.500 1 5.500 1 5.500-1.500C17.500 15 15 12 12 12z", "M5 10.500h.01", "M9 6.500h.01", "M15 6.500h.01", "M19 10.500h.01"], false);
export const IInfo = make(["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"], false);
export const IShrink = make(["M14 4v6h6", "M10 20v-6H4", "M14 10l7-7", "M10 14l-7 7"], false);
export const IPlus = make(["M12 5v14", "M5 12h14"], false);
export const IMore = make(["M5 12h.01", "M12 12h.01", "M19 12h.01"], false);
export const IBack = make("M15 18l-6-6 6-6", false);
export const IForward = make("M9 18l6-6-6-6", false);
export const ISettings = make([
  "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
], false);
export const IClose = make(["M18 6 6 18", "M6 6l12 12"], false);
export const IRadio = make(["M4.9 19.1a10 10 0 0 1 0-14.2", "M7.8 16.2a6 6 0 0 1 0-8.4", "M16.2 7.8a6 6 0 0 1 0 8.4", "M19.1 4.9a10 10 0 0 1 0 14.2", "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"], false);
export const IVideo = make(["M4 6h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 14 18H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 6z", "M15.5 10.5l6-3.5v10l-6-3.5"], false);
export const IVideoOff = make(["M7 6h7a1.5 1.5 0 0 1 1.5 1.5V12", "M15.5 16.5A1.5 1.5 0 0 1 14 18H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 3.5 6.1", "M15.5 10.5l6-3.5v10l-3-1.7", "M2.5 3l18 18"], false);
export const IMusic = make(["M9 18V5l12-2v13", "M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"], false);
export const ITrash = make(["M3 6h18", "M8 6V4h8v2", "M6 6l1 14h10l1-14"], false);
export const IEdit = make(["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"], false);

export function IDownload({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  );
}

export const IWifiOff = make(["M3 3l18 18", "M8.5 16.5a5 5 0 0 1 7 0", "M5 13a10 10 0 0 1 4.5-2.600", "M14.500 10.400A10 10 0 0 1 19 13", "M2 9.500A15 15 0 0 1 6.500 6.600", "M10.500 5.600A15 15 0 0 1 22 9.500", "M12 20h.01"], false);
export const IWarn = make(["M12 3.500 22 20.500H2z", "M12 10v4.500", "M12 17.500h.01"], false);
export const IMicOff = make(["M3 3l18 18", "M9 9v2a3 3 0 0 0 4.500 2.600", "M15 11V6a3 3 0 0 0-5.700-1.300", "M5.500 11a6.500 6.500 0 0 0 10.500 5", "M18.500 11a6.500 6.500 0 0 1-.6 2.700", "M12 17.500V21"], false);
export const IDisc = make(["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M6.500 12A5.500 5.500 0 0 1 12 6.500"], false);
export const ISide = make(["M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M9.500 4v16"], false);
export const ICheck = make("M5 12.500l4.500 4.500L19 7.500", false);
export const IStats = make(["M6 20V10M12 20V4M18 20v-7"], false);
export const IFolder = make(["M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"], false);
