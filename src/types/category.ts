export type Category = {
  id: string;
  title: string;
  description: string;
  links?: readonly { href: string; label: string }[];
};
