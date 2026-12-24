// The tested opening pictures per story type (creator hub, owner 2026-12-24): camera, place and pose only. The writer of
// the 5-second opening (opening.mjs) picks one and writes the words; a small model framing its own close-up missed the
// face 3 times out of 4. Every one of these was looked at.
export const HOOK_SHOTS = {
  'window-witness': [
    {"set":"lobbyCam","o":{},"zoom":[1.2,1.6],"at":[356,920],"act":[{"a":"walkToward","x":356,"y":950,"to":1,"from":0,"grow":1.5,"side":1,"size":1.8,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"peephole","o":{},"zoom":[1.6,2],"at":[360,560],"act":[{"a":"faceAtGlass","x":360,"y":560,"to":1,"from":0,"side":1,"size":1.4,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"peephole","o":{},"zoom":[1.1,1.5],"at":[360,560],"act":[{"a":"bust","x":360,"y":1100,"to":1,"who":"VILLAIN","expr":"calm","from":0,"side":1,"size":1.6,"light":0.9,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"frontDoor","o":{},"zoom":[1.3,1.7],"at":[355,600],"act":[{"a":"bust","x":360,"y":1100,"to":1,"who":"VILLAIN","from":0,"side":1,"size":1.4,"light":0.9,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'under-the-bed': [
    {"set":"underBed","o":{"torch":[[360,700],[360,700]],"threat":0},"zoom":[1.5,1.9],"at":[340,720],"act":[{"a":"bust","x":380,"y":800,"to":1,"who":"VILLAIN","from":0,"side":1,"size":0.62,"tilt":-1.45,"light":0.85,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"landing","o":{"threat":0},"zoom":1,"act":[{"a":"bust","x":360,"y":1120,"to":1,"who":"VILLAIN","expr":"smile","from":0,"side":1,"size":1.5,"light":0.85,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"landing","o":{"threat":0},"zoom":[1.4,1.9],"at":[440,820],"act":[{"a":"headTilt","x":452,"y":1010,"to":1,"from":0,"side":-1,"size":1.4,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'doorbell-cam': [
    {"set":"landing","o":{"threat":0},"zoom":[1.4,1.8],"at":[360,900],"act":[{"a":"headTilt","x":360,"y":1050,"to":1,"from":0,"side":1,"size":1.8,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"kitchenWindow","o":{"threat":0},"zoom":[2.2,2.8],"at":[250,440],"act":[{"a":"faceAtGlass","x":360,"y":450,"to":1,"from":0,"side":1,"size":1.6,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"bedroom","o":{"threat":0},"zoom":[1.3,1.6],"at":[470,1000],"act":[{"a":"bust","x":360,"y":1120,"to":1,"who":"VILLAIN","expr":"smile","from":0,"side":1,"size":1.5,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'back-seat': [
    {"set":"mirrorClose","o":{"threat":0},"zoom":[1.4,1.9],"at":[360,650],"act":[{"a":"bust","x":360,"y":800,"to":1,"who":"VILLAIN","from":0,"side":1,"size":0.8,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'last-train': [
    {"set":"connectingDoor","o":{"threat":0},"zoom":[1.6,2.1],"at":[360,420],"act":[{"a":"faceAtGlass","x":360,"y":420,"to":1,"from":0,"side":1,"size":1.8,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'night-shift': [
    {"set":"mallCorridor","o":{"lights":0.3},"zoom":[1.2,1.5],"at":[360,900],"act":[{"a":"headTilt","x":360,"y":1150,"to":1,"from":0,"side":1,"size":1.5,"light":0.5,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"cctvWall","o":{"moved":1,"threat":0},"zoom":[1.3,1.6],"at":[523,800],"act":[{"a":"bust","x":360,"y":1100,"to":1,"who":"VILLAIN","expr":"calm","from":0,"side":1,"size":1.4,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'grandmas-rules': [
    {"set":"kitchenWindow","o":{"threat":0},"zoom":[1.6,2],"at":[250,440],"act":[{"a":"bust","x":250,"y":560,"to":1,"who":"VILLAIN","from":0,"side":1,"size":1,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"bedroom","o":{"threat":0},"zoom":[1.3,1.7],"at":[470,1100],"act":[{"a":"bust","x":420,"y":1160,"to":1,"who":"VILLAIN","expr":"calm","from":0,"side":1,"size":1.2,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"kitchenWindow","o":{"threat":0},"zoom":[1.4,1.9],"at":[300,520],"act":[{"a":"faceAtGlass","x":360,"y":450,"to":1,"from":0,"side":1,"size":1.6,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"gardenWindow","o":{"near":0.9,"threat":0},"zoom":[1.6,2.2],"at":[360,900],"act":[{"a":"faceAtGlass","x":360,"y":1000,"to":1,"from":0,"side":1,"size":1.8,"light":0.7,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'baby-monitor': [
    {"set":"livingRoom","o":{"threat":0},"zoom":[1.4,1.9],"at":[360,1050],"act":[{"a":"bust","x":360,"y":1090,"to":1,"who":"VILLAIN","expr":"smile","from":0,"side":1,"size":1.4,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"livingRoom","o":{"threat":0},"zoom":[1.3,1.8],"at":[400,1000],"act":[{"a":"headTilt","x":400,"y":1150,"to":1,"from":0,"side":-1,"size":1.8,"light":0.85,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
  'voicemail': [
    {"set":"wardrobe","o":{"open":1,"threat":0},"zoom":[1.4,1.8],"at":[360,700],"act":[{"a":"bust","x":360,"y":1100,"to":1,"who":"VILLAIN","expr":"smile","from":0,"side":1,"size":1.5,"light":0.7,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"kitchenWindow","o":{"threat":0},"zoom":[1.4,1.9],"at":[250,440],"act":[{"a":"faceAtGlass","x":360,"y":450,"to":1,"from":0,"side":1,"size":1.6,"light":0.8,"speed":1}],"glitch":true,"sting":true,"shake":3},
    {"set":"landing","o":{"threat":0},"zoom":[1.3,1.6],"at":[360,900],"act":[{"a":"bust","x":360,"y":1120,"to":1,"who":"VILLAIN","from":0,"side":1,"size":1.4,"light":0.75,"speed":1}],"glitch":true,"sting":true,"shake":3},
  ],
};
