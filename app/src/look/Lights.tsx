import { GRADIENTS } from "../../../player/draw/light.ts";

/** The two gradients of the light in the pictures. The app has them once, for all pictures. */
export const Lights = () => (
  <svg className="lights" width="0" height="0" aria-hidden="true">
    <defs>
      {GRADIENTS.map(({ id, ink, stops }) => (
        <radialGradient key={id} id={id}>
          {stops.map(([at, much]) => (
            <stop key={at} offset={at} stopColor={ink} stopOpacity={much} />
          ))}
        </radialGradient>
      ))}
    </defs>
  </svg>
);
