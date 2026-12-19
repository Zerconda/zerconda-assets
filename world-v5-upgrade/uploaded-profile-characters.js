export const uploadedCharacterCredit = {
 author: "restore50",
 license: "CC BY 4.0",
 licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
};

export const starterProfileArmAsset = "./assets/starter-profile-rigged-hands-v770.glb";

const refinedFaces = new Set(["beige-tee", "casual-confidence"]);

export const uploadedProfileCharacters = [
 ["gangster", "Gangster Style", "gangster-style-portrait-c850a31353a747d89e7fcbc78aa4b121"],
 ["beige-tee", "Beige T-Shirt", "casual-portrait-of-a-man-in-a-beige-t-shirt-dd932052623843d0bf5de660974d84d3"],
 ["beige-knit", "Beige Knit", "casual-beige-knit-look-e92cefa2b26e47dc953cfdd16dbc076b"],
 ["casual-confidence", "Casual Confidence", "casual-confidence-603d1c4ca26b43458a992827579e05da"],
].map(([name, label, source], index) => ({
 id: `profile-scan-${name}`,
 label,
 option: `Male Option ${index + 6}`,
 asset: `./assets/profile-scan-${name}${refinedFaces.has(name) ? "-refined" : ""}.glb${name === "gangster" ? "?v=20261205-level-sneakers" : ""}`,
 source: `https://sketchfab.com/3d-models/${source}`,
 ...(name === "beige-knit" && {portraitAsset:"./assets/profile-scan-beige-knit-standing.glb?v=20261205-collar"}),
}));

// owner: complete characters (body, face, hair and clothes in one rigged GLB), no customization
uploadedProfileCharacters.push({
 id: "profile-char-white-tee", label: "White Tee", option: "Male Option 1", complete: true,
 asset: "./assets/profile-char-white-tee-v18.glb",
 source: "https://www.meshy.ai/posts/standing-man-in-casual-clothes-01a1ef20-9181-771a-a3d3-59a749515bc4",
 credit: {author: "Meshy community (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · rig repaired for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-athletic-man", label: "Athletic Man", option: "Male Option 2", complete: true,
 asset: "./assets/profile-char-athletic-man-v2.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-green-polo", label: "Green Polo", option: "Male Option 3", complete: true,
 asset: "./assets/profile-char-green-polo-v3.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-mandy", label: "Mandy", option: "Female Option 1", complete: true, female: true,
 asset: "./assets/profile-char-mandy-v6.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-athletic", label: "Athletic", option: "Female Option 2", complete: true, female: true,
 asset: "./assets/profile-char-athletic-v3.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-studio", label: "Studio", option: "Female Option 3", complete: true, female: true,
 asset: "./assets/profile-char-studio-v5.glb", studioRoughness: .95,
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
// owner (Dec 18): five more of his Meshy characters
uploadedProfileCharacters.push({
 id: "profile-char-casual-studio", label: "Casual Studio", option: "Male Option 4", complete: true,
 asset: "./assets/profile-char-casual-studio-v1.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-steady-balance", label: "Steady Balance", option: "Female Option 4", complete: true, female: true,
 asset: "./assets/profile-char-steady-balance-v2.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-navy-suit", label: "Navy Suit", option: "Male Option 5", complete: true,
 asset: "./assets/profile-char-navy-suit-v2.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-kd", label: "KD", option: "Male Option 6", complete: true,
 asset: "./assets/profile-char-kd-v2.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-olive-hoodie", label: "Olive Hoodie", option: "Male Option 7", complete: true,
 asset: "./assets/profile-char-olive-hoodie-v1.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
uploadedProfileCharacters.push({
 id: "profile-char-black-dress", label: "Black Dress", option: "Female Option 5", complete: true, female: true,
 asset: "./assets/profile-char-black-dress-v1.glb",
 source: "https://www.meshy.ai",
 credit: {author: "Meshy (model created with Meshy)", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"},
 adaptation: " · prepared for Zerconda",
});
// owner: only these finished characters are offered; anyone on an older character moves onto one of them
export function completeCharacterFor(female) { return uploadedProfileCharacters.find(c => c.complete && !!c.female === !!female); }
export function isCompleteCharacter(id) { return !!uploadedProfileCharacters.find(c => c.complete && c.id === id); }

export function uploadedProfileCharacter(id) {
 return uploadedProfileCharacters.find(character => character.id === id);
}

export function initializeUploadedLook(appearance) {
 if (!uploadedProfileCharacter(appearance.model)) return appearance;
 if (appearance.outfit?.scanOverrides) {
  const style = appearance.details?.facialHair;
  return style && style !== "original" ? appearance : {
   ...appearance,
   details: { ...appearance.details, facialHair: "none" },
  };
 }
 return {
  ...appearance,
  outfit: { ...appearance.outfit, scanOverrides: {} },
  hair: { ...appearance.hair, style: "original", color: "" },
  details: { ...appearance.details, eyes: "", skin: "", facialHair: "none" },
 };
}

export function uploadedPlayerClips(asset) {
 const find = name => asset?.animations?.find(clip => clip.name === name && clip.tracks.length);
 const clips = ["idle", "walk", "run", "dance"].map(name => find(name) || (name === "dance" ? find("idle") : null));   // no dance clip yet: stands idle
 if (clips.some(clip => !clip)) throw new Error("The character is missing a movement animation.");
 return clips;
}

export function writeUploadedCharacterCredit(element, character) {
 const link = (label, url) => {
  const anchor = document.createElement("a");
  anchor.textContent = label;
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener";
  return anchor;
 };
 const { author, license, licenseUrl } = character.credit ?? uploadedCharacterCredit;
 element.replaceChildren(link(character.label, character.source), ` by ${author} · `,
  link(license, licenseUrl), character.adaptation ?? " · optimized and rigged for Zerconda");
}
