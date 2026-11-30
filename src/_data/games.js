// The game types, in the order of t.types.items and t.roles.boxes of the language files (index = game type).
// Language-neutral data only; the texts of a game type page are in the language files under pg_<slug>.
// A new game type is a new entry here plus its texts (types.items, roles.boxes, pg_<slug>); no template code changes.
//   slug   path of its sub page: /<lang>/<slug>/
//   pair   two panel pictures for the card on the landing page
//   roles  one entry per row of t.roles.boxes[i].rows: w = phone page (src/assets/<lang>/phone/<w>.png), p = panel pictures
//   setups one entry per set-up of pg_<slug>.setups: ctl = the controlling device ("tablet": picture of the page, "phone": phone page, "phones": the five units (p) and the three phone pages (devs) of the Maxi set-up)
export default [
  {
    slug: "basketball",
    pair: ["shot_run", "clock_run"],
    roles: [
      { w: "shot", p: ["shot_ready", "shot_run", "shot_expired"] },
      { w: "game", p: ["clock_ready", "clock_run", "clock_last", "clock_end", "clock_ot"] },
      { w: "score", p: ["score", "home", "guest", "score_rise"] },
    ],
    setups: [
      { ctl: { kind: "tablet", n: "tablet_mini", w: 615, h: 247 } },
      { ctl: { kind: "tablet", n: "tablet_midi", w: 615, h: 348 } },
      { ctl: { kind: "phones", p: ["shot_run", "home", "clock_run", "guest", "shot_run"], devs: ["shot", "game", "score"] } },   // panel pictures of the units (texts t.build.units) and phone pages of the officials (texts t.build.officials)
    ],
  },
  {
    slug: "circuit-training",
    pair: ["cc1", "cc3"],
    roles: [{ w: "cc", p: ["cc1", "cc3", "cc2", "cc_big"] }],
    setups: ["cc", "cc_3", "cc_4", "cc_5"].map(n => ({ ctl: { kind: "phone", n } })),   // the wheel of the phone page with 2, 3, 4 and 5 stations
  },
  {
    slug: "stopwatch",
    pair: ["tb_timer", "tb_countdown"],
    roles: [
      { w: "tb", p: ["tb_timer", "tb_timer_pause", "tb_timer_done"] },
      { w: "tb", p: ["tb_countdown", "tb_countdown_alarm", "tb_countdown_done"] },
    ],
    setups: [1, 2, 3].map(() => ({ ctl: { kind: "phone", n: "tb" } })),
  },
  {
    slug: "interval-timer",
    pair: ["iv_work_combi", "iv_rest_combi"],
    roles: [
      { w: "iv", p: ["iv_prep_combi", "iv_work_combi", "iv_rest_combi"] },
      { w: "iv", p: ["iv_work_time", "iv_rest_time"] },
      { w: "iv", p: ["iv_work_rounds", "iv_rest_rounds"] },
    ],
    setups: [1, 2, 3, 4].map(() => ({ ctl: { kind: "phone", n: "iv" } })),
  },
];
