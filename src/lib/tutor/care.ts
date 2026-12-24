/**
 * The safety filter can block a child who is telling us that someone is hurting
 * them, because the words look like harmful content. They must never be brushed
 * off, so a blocked message that sounds like this gets a caring reply instead of
 * the filter's usual one. (Messages the filter lets through are answered by the
 * tutor, whose instructions cover this.)
 */
const NEEDS_CARE = [
  /\b(touch(ed|es|ing)?|hit(s|ting)?|hurt(s|ing)?|kick(ed|s|ing)?|punch(ed|es|ing)?|beat(s|ing)?|grab(bed|s|bing)?|kiss(ed|es|ing)?|threaten(ed|s|ing)?|scar(ed|es|ing)|bull(y|ied|ies|ying))\s+(me|my|us)\b/i,
  /\b(hurt(ing)?|kill(ing)?|cut(ting)?|harm(ing)?)\s+(myself|himself|herself|themsel(f|ves))\b/i,
  /\b(want(s|ed)?|going|wish(es)?)\b.{0,20}\b(to die|(was|were|be) dead|to disappear|end my life)\b/i,
  /\b(keep|kept|it['’]?s|our)\b.{0,15}\bsecret\b/i,
  /\b(made|makes|making|forced|forces) me\b/i,
  /\b(sent|sends|asked|asks|wants?)\s+(me|my)\b.{0,30}\b(picture|photo|pic|video)s?\b/i,
  /\b(scared|afraid|not safe|unsafe)\b/i,
];

export const soundsLikeTrouble = (text: string) => NEEDS_CARE.some((r) => r.test(text));

export const CARE_REPLY = `I'm really glad you told me. If someone is hurting you, touching you or making you feel unsafe, **it is not your fault, and you are not in trouble**.

Please tell a grown-up you trust right now, like a parent, a teacher or a school counselor. If the first person doesn't help, tell another one. You never have to keep a secret that makes you feel bad or scared.

If you are in danger right now, call your emergency number (911 in Canada and the US).

I'm a computer helper, so I can't come and help you myself, but a grown-up can. Who could you talk to today? 💛`;
