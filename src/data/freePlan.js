// What a free Zyvo account gets, said the same way everywhere: Home, the
// "Is Zyvo free" post and its JSON-LD. It matches the Free block on /pricing
// (5 AI images every 30 days and one free 10-second video preview; full videos need a plan).
//
// Plain JS (no JSX, no import.meta, no JSON imports): Node build scripts
// import this file too.
//
// Rule: no page may suggest a full video is free. What is free: the image
// generator's allowance and one 10-second Cutaway preview per account.

export const FREE_PLAN_LINE = "Start free with 5 image generations and one free 10-second video preview. Full videos need a paid plan.";

// FAQ on /blog/is-zyvo-free (the post and its JSON-LD).
export const IS_ZYVO_FREE_FAQ = [
  {
    q: "Is Zyvo actually free?",
    a: "Zyvo is free to start. A free account gets 5 image generations and one free 10-second video preview in the AI image generator every 30 days, with no card needed. Full videos need a paid plan.",
  },
  {
    q: "What can I do without paying?",
    a: "Generate 5 images every 30 days in the AI image generator and look around every tool to see how it works. Making full videos needs a paid plan.",
  },
  {
    q: "How does the credit system work?",
    a: "Paid plans add credits to your balance every month. Every generation uses credits based on the tool, the length or number of scenes and the quality you choose, and you see the cost before you start.",
  },
  {
    q: "What happens if I don't have enough credits?",
    a: "The generator lets you know before starting if your balance isn't enough to complete the generation you've configured — you won't be charged partway through and left with an incomplete result.",
  },
  {
    q: "Do unused credits expire?",
    a: "Monthly credits add to your balance; they don't reset to zero. One-time credit packs never expire.",
  },
];
