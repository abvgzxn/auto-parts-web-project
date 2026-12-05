export type AssortmentImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type AssortmentGroup = {
  title: string;
  items: readonly string[];
  image?: AssortmentImage;
};

export type AssortmentPage = {
  slug: string;
  directionName: string;
  assortmentHeading: string;
  h1: string;
  title: string;
  description: string;
  intro: string;
  groups: readonly AssortmentGroup[];
  relatedSlugs: readonly string[];
};
