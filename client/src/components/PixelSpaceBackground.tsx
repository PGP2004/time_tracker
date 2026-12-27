import backgroundGif from "../assets/background.gif";

// Full-screen backdrop: the animated pixel night-sky gif the user
// picked (from https://imgur.com/gallery/c-ObamWNY), copied into
// assets so the app owns the bytes. It covers the whole screen
// behind the solid black UI panel, scaled up with pixelated
// rendering so the pixels stay chunky instead of blurring.
export function PixelSpaceBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black"
    >
      <img
        src={backgroundGif}
        alt=""
        className="h-full w-full object-cover [image-rendering:pixelated]"
      />
    </div>
  );
}
