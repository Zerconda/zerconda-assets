import {avatarBaseModel} from "./avatar-presets.js?v=20261208-v214";
export const hasOliveShirt = outfit => outfit?.tee === false && outfit.topAsset === "olive";
export const hasLongSleeveShirt = outfit =>
 outfit?.tee === false && (outfit.topAsset === "long-sleeve" || outfit.topAsset === "olive");
export const hasDenimPants = outfit => outfit?.shorts === false && outfit.bottomAsset === "denim";

export function modularProfileBodyMask(outfit, modelId) {
 modelId = avatarBaseModel(modelId);
 // Option 3's stock long-sleeve cut removes skin the fitted crew neck needs.
 const fittedCrew = modelId === "resident-10" && hasLongSleeveShirt(outfit);
 const topMask = fittedCrew || outfit.topStyle === "sports-bra" ? 0 : outfit.tee === false ? 512 : 8;
 // Skirts and flats leave the legs and feet bare (the skin stays).
 const skirt = /^(skirt-|leggings)/.test(outfit.bottomStyle || ""), flats = outfit.shoeStyle === "flats";
 return (flats ? 0 : 1) | topMask | (skirt ? 0 : outfit.shorts ? 256 : 2);
}

const license = {
 license: "CC BY 4.0",
 licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
};

export const oliveShirtCredit = {
 label: "Olive Long-Sleeve Casual Pose",
 source: "https://sketchfab.com/3d-models/olive-long-sleeve-casual-pose-052ee69f0b474922a80502bfc8739cab",
 credit: {...license,author:"restore50"},
 adaptation: " · shirt fitted and rigged for Zerconda",
};

export const longSleeveShirtCredit = {
 label: "Shirt with long sleeves",
 source: "https://sketchfab.com/3d-models/shirt-with-long-sleeves-24c023f40b564e7ea1188a82136a594a",
 credit: {...license,author:"EliasCoptere"},
 adaptation: " · fitted and rigged for Zerconda",
};

export const denimPantsCredit = {
 label: "Jeans Denim Pants",
 source: "https://sketchfab.com/3d-models/jeans-denim-pants-8825d68eae214fa58a34742e5bfa0ab3",
 credit: {...license,author:"Obridje"},
 adaptation: " · fitted and rigged for Zerconda",
};

// The crew-neck white T-shirt on the shared-body avatars.
export const crewTeeCredit = {
 label: "T-SHIRT 3D Model Free",
 source: "https://sketchfab.com/3d-models/t-shirt-3d-model-free-408000a9975a4c34866b42dfaca4fa75",
 credit: {...license,author:"Mohammad Rajabloo"},
 adaptation: " · simplified, fitted and rigged to the Zerconda shared body",
};

export const riggedHandsCredit = {
 label: "Hands model rigged",
 source: "https://sketchfab.com/3d-models/hands-model-rigged-cbefd9fe847541dd8192e3281adf1bce",
 credit: {...license,author:"SomeOne34321"},
 adaptation: " · arms and hands fitted and rigged for Zerconda",
};
