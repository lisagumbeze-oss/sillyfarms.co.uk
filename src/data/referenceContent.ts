// Auto-generated from https://sillyfarms.co/ reference audit and adapted for Silly Farms UK (sillyfarms.co.uk)

export interface ReferenceCoaItem {
  readonly title: string;
  readonly category: 'Chocolates' | 'Tablets' | 'Gummies';
  readonly productSlug: string;
  readonly pdfUrl: string;
}

export interface ReferenceReviewHighlight {
  readonly productName: string;
  readonly productSlug: string;
  readonly quote: string;
  readonly rating: number;
}

export interface ReferenceFaqItem {
  readonly question: string;
  readonly answer: string;
  readonly linkLabel?: string;
  readonly linkTo?: string;
}

export interface ReferenceFlavorMeta {
  readonly chipColor: string;
  readonly packageUnit: string;
  readonly coaPdfUrl: string | null;
  readonly ingredientsText: string;
  readonly containsAllergens: readonly string[];
  readonly facilityAllergensText: string | null;
  readonly warningsText: string;
}

export const REFERENCE_COAS: readonly ReferenceCoaItem[] = [
  {
    "title": "BUTTERCUP",
    "category": "Chocolates",
    "productSlug": "buttercup",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115409-buttercup-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "CARAMEL CRUNCH",
    "category": "Chocolates",
    "productSlug": "caramel-crunch",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115405-caramel-crunch-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "CINNAMAGIC",
    "category": "Chocolates",
    "productSlug": "cinnamagic",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115402-cinnamagic-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "COOKIES AND MAGIC",
    "category": "Chocolates",
    "productSlug": "cookies-and-magic",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115403-cookies-and-magic-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "FRUITY TUNES",
    "category": "Chocolates",
    "productSlug": "fruity-tunes",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115408-fruity-tunes-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "MATCHA HEAVEN",
    "category": "Chocolates",
    "productSlug": "matcha-heaven",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115410-matcha-heaven-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "MILK CHOCOLATE",
    "category": "Chocolates",
    "productSlug": "milk-chocolate",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115401-milk-chocolate-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "SMORES",
    "category": "Chocolates",
    "productSlug": "smores",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115406-smores-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "STRAWBERRY MILKSHAKE",
    "category": "Chocolates",
    "productSlug": "strawberry-milkshake",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115407-strawberry-milkshake-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "WAVY WAFER",
    "category": "Chocolates",
    "productSlug": "wavy-wafer",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115404-wavy-wafer-silly-farms.pdf?v=1751130991"
  },
  {
    "title": "Dubai Chocolate",
    "category": "Chocolates",
    "productSlug": "dubai-chocolate",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/3986165540683785581.pdf?v=1758662071"
  },
  {
    "title": "Bloomin Cherry",
    "category": "Tablets",
    "productSlug": "bloomin-cherry",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Bloomin_Cherry_COA.pdf?v=1764905117"
  },
  {
    "title": "Blue Mintini",
    "category": "Tablets",
    "productSlug": "blue-mintini",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Silly_Tab_-_Blue_Mintini.pdf?v=1756862768"
  },
  {
    "title": "Lemon Zesty",
    "category": "Tablets",
    "productSlug": "lemon-zesty",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Lemon_Zesty_PSY_COA.pdf?v=1764905117"
  },
  {
    "title": "Popmint",
    "category": "Tablets",
    "productSlug": "popmint",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Popmint_PSY_COA.pdf?v=1764905117"
  },
  {
    "title": "Sunburst",
    "category": "Tablets",
    "productSlug": "sunburst-tabs",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Sunburst_PSY_COA.pdf?v=1764905117"
  },
  {
    "title": "Berry Wonderland",
    "category": "Gummies",
    "productSlug": "mixed-berries-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Berry_Wondrland_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Melon Magic",
    "category": "Gummies",
    "productSlug": "melon-magic-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Melon_Magic_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Paradise Punch",
    "category": "Gummies",
    "productSlug": "paradise-punch-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Paradise_Punch_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Peachy Euphoria",
    "category": "Gummies",
    "productSlug": "peach-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Peachy_Euphoria_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Summer Crush",
    "category": "Gummies",
    "productSlug": "pineapple-ghost-pepper-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Summer_Crush_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Skittleburst",
    "category": "Gummies",
    "productSlug": "skittle-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Skittle_Burst_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Strawberry Symphony",
    "category": "Gummies",
    "productSlug": "strawberry-gummies",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Strawberry_Symphony_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Dragon Bloom",
    "category": "Gummies",
    "productSlug": "dragon-bloom-1",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Dragon_Bloom_PSY_COA.pdf?v=1790022604"
  },
  {
    "title": "Guava Groove",
    "category": "Gummies",
    "productSlug": "guava-groove",
    "pdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Guava_Groove_PSY_COA.pdf?v=1790022604"
  }
];

export const REFERENCE_FLAVOR_META: Readonly<Record<string, ReferenceFlavorMeta>> = {
  "buttercup": {
    "chipColor": "#ffbd35",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115409-buttercup-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), OH! Nuts Mini Non-Dairy Crunchy Peanut Butter Cups (Partially Defatted Peanut Flour, Peanuts, Citric Acid, Cocoa), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Peanuts",
      "Milk"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Wheat, Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "caramel-crunch": {
    "chipColor": "#ffc059",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115405-caramel-crunch-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Caramel Chocolate Topping (Artificial Flavor), Sugar, Enriched Wheat Flour (Wheat Flour, Niacin, Folic Acid), Palm Oil, Corn Syrup, Skim Milk.), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk",
      "Wheat"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "cinnamagic": {
    "chipColor": "#ff9e5a",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115402-cinnamagic-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, White Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Titanium Dioxide Color), Coconut Sugar (100% Organic Coconut Palm Sugar), Cascadian Farms Cinnamon Toast Crunch Cereal (Whole Grain Wheat, Rice Flour, Cinnamon, Caramel Color, Folic Acid), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk",
      "Wheat"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "cookies-and-magic": {
    "chipColor": "#a8aafc",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115403-cookies-and-magic-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Oreo Blend (Unbleached Enriched Flour, Niacin, Riboflavin, Baking Soda and/or Calcium Phosphate, Natural Flavor), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk",
      "Wheat"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "fruity-tunes": {
    "chipColor": "#ff88b3",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115408-fruity-tunes-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, White Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Titanium Dioxide Color), Coconut Sugar (100% Organic Coconut Palm Sugar), Nature’s Path Cheetah Chomps Cereal Blend (Rice, Coconut Oil, Yellow 6, Turmeric Oleoresin), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Cordyceps, Chaga, Reishi)",
    "containsAllergens": [
      "Milk"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Wheat, Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "matcha-heaven": {
    "chipColor": "#bad768",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115410-matcha-heaven-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, White Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Titanium Dioxide Color), Coconut Sugar (100% Organic Coconut Palm Sugar), Organic Matcha Powder (Matcha Leaf Powder, L-Theanine, Caffeine), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Wheat, Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "milk-chocolate": {
    "chipColor": "#76cae9",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115401-milk-chocolate-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Wheat, Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "smores": {
    "chipColor": "#ebae65",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115406-smores-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Graham Cracker Crumbs (Folic Acid, Graham Flour, Molasses, Honey) Dehydrated Marshmallow (Cornstarch, Gelatin, FD&C Blue 1), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk",
      "Wheat"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "strawberry-milkshake": {
    "chipColor": "#ff90a6",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115407-strawberry-milkshake-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Freeze Dried Strawberries, Organic Freeze Dried Strawberry Powder, Proprietary Nootropic Mushroom Blend (Lion’s Mane, Reishi, Cordyceps, Chaga, Rhodiola Rosea)",
    "containsAllergens": [
      "Milk"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), Wheat, Soy, and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "wavy-wafer": {
    "chipColor": "#e6a28b",
    "packageUnit": "15 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/115404-wavy-wafer-silly-farms.pdf?v=1751130991",
    "ingredientsText": "7 GRAMS MUSHROOM EXTRACT Cocoa Butter, Cocoa Blend (Sugar, Palm Kernel Oil, Whey, Nonfat Milk Powder, Sunflower Lecithin, Vanilla Powder, Vanilla Extract (Ground Vanilla Beans), Coconut Sugar (100% Organic Coconut Palm Sugar), Bauducco Chocolate Wafers (Cane Sugar, Vegetable Oil, Cornstarch, Natural Flavor, Baking Soda, Wheat Flour, Soy Lecithin), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Cordyceps, Chaga, Reishi)",
    "containsAllergens": [
      "Milk",
      "Wheat",
      "Soy"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Pistachio, Pecans), and Sesame.",
    "warningsText": "Read the label before use. Do not drive or operate machinery after use."
  },
  "skittle-gummies": {
    "chipColor": "#46d5bb",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Skittle_Burst_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavors (Strawberry, Orange, Lemon, Grape, and Apple Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "peach-gummies": {
    "chipColor": "#ff9465",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Peachy_Euphoria_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Peach Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "mixed-berries-gummies": {
    "chipColor": "#b197ff",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Berry_Wondrland_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Blueberry, Raspberry, and Strawberry Juices), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "paradise-punch-gummies": {
    "chipColor": "#64c5ff",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Paradise_Punch_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Orange, Pineapple, Passionfruit, Guava, and Papaya Juices), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "strawberry-gummies": {
    "chipColor": "#ff89a2",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Strawberry_Symphony_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Strawberry Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "dragon-bloom-1": {
    "chipColor": "#fa79bf",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Dragon_Bloom_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Dragon Fruit Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "pineapple-ghost-pepper-gummies": {
    "chipColor": "#ff984e",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Summer_Crush_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Orange Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "melon-magic-gummies": {
    "chipColor": "#96da82",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Melon_Magic_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Watermelon Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "guava-groove": {
    "chipColor": "#ff9c9c",
    "packageUnit": "1 bag",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Guava_Groove_PSY_COA.pdf?v=1790022604",
    "ingredientsText": "7 Grams Per Bag Cane Sugar, Tapioca Syrup, Distilled Water, Pectin, Natural Flavor (Guava Juice), Citric Acid, Malic Acid, Sodium Citrate, Coconut Oil, Natural Colors, Sunflower Oil, Proprietary Mushroom Blend (Lion’s Mane, Chaga, Reishi, Cordyceps, Rhodiola Rosea).",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "sunburst-tabs": {
    "chipColor": "#a599ff",
    "packageUnit": "3 tabs per pack",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Sunburst_PSY_COA.pdf?v=1764905117",
    "ingredientsText": "333MG Per Serving Natural Binders & Fillers, Proprietary Mushroom & Nootropic blend.",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "blue-mintini": {
    "chipColor": "#6dbef8",
    "packageUnit": "3 tabs per pack",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/Silly_Tab_-_Blue_Mintini.pdf?v=1756862768",
    "ingredientsText": "333MG Per Serving Natural Binders & Fillers, Proprietary Mushroom & Nootropic blend.",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "bloomin-cherry": {
    "chipColor": "#ff788e",
    "packageUnit": "3 tabs per pack",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Bloomin_Cherry_COA.pdf?v=1764905117",
    "ingredientsText": "333MG Per Serving Natural Binders & Fillers, Proprietary Mushroom & Nootropic blend.",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "lemon-zesty": {
    "chipColor": "#cddd50",
    "packageUnit": "3 tabs per pack",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Lemon_Zesty_PSY_COA.pdf?v=1764905117",
    "ingredientsText": "333MG Per Serving Natural Binders & Fillers, Proprietary Mushroom & Nootropic blend.",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "popmint": {
    "chipColor": "#6fdabf",
    "packageUnit": "3 tabs per pack",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/SILLY_TAB_Popmint_PSY_COA.pdf?v=1764905117",
    "ingredientsText": "333MG Per Serving Natural Binders & Fillers, Proprietary Mushroom & Nootropic blend.",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRI's or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "dubai-chocolate": {
    "chipColor": "#b6e4bc",
    "packageUnit": "3 pieces per bar",
    "coaPdfUrl": "https://cdn.shopify.com/s/files/1/0678/7665/1262/files/3986165540683785581.pdf?v=1758662071",
    "ingredientsText": "10 GRAMS MUSHROOM EXTRACT Sugar, Cocoa Butter, Whole Milk Powder, Chocolate Liquor, Whey Powder, Vanilla Powder, Vanilla Extract (Finely Ground Vanilla Beans) Emulsifiers, Filling (Pistachio, Sugar, Vegetable Fat, Roasted Kadayif, Wheat Flour, Water), Proprietary Nootropic Mushroom Blend (Lion’s Mane, Cordyceps, Chaga, Reishi)",
    "containsAllergens": [
      "Milk",
      "Tree Nuts (Pistachio)",
      "Wheat"
    ],
    "facilityAllergensText": "This product is processed in a facility that also processes Peanuts, Tree Nuts (Hazelnut, Almond, Walnut, Coconut, Pecans), and Sesame.",
    "warningsText": "Do not operate a vehicle or heavy machinery while taking this product. Do not take this product if you are pregnant, lactating, or taking medications. Individuals who have taken or are currently taking SSRIs or any other serotonin modifiers may experience a significant reduction in the effects."
  },
  "silly-shirt": {
    "chipColor": "#f5b8c8",
    "packageUnit": "Unisex Heavyweight Tee",
    "coaPdfUrl": null,
    "ingredientsText": "100% Combed Ring-Spun Cotton",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Machine wash cold inside out. Tumble dry low."
  },
  "silly-smoke": {
    "chipColor": "#c9d1cb",
    "packageUnit": "Unisex Heavyweight Tee",
    "coaPdfUrl": null,
    "ingredientsText": "100% Combed Ring-Spun Cotton",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Machine wash cold inside out. Tumble dry low."
  },
  "silly-stars": {
    "chipColor": "#ffd875",
    "packageUnit": "Unisex Heavyweight Tee",
    "coaPdfUrl": null,
    "ingredientsText": "100% Combed Ring-Spun Cotton",
    "containsAllergens": [],
    "facilityAllergensText": null,
    "warningsText": "Machine wash cold inside out. Tumble dry low."
  }
};

export const BEST_SELLER_SLUGS: readonly string[] = [
  'dubai-chocolate',
  'skittle-gummies',
  'bloomin-cherry',
  'milk-chocolate',
  'peach-gummies',
  'sunburst-tabs',
  'caramel-crunch',
  'buttercup',
];

export const FIVE_STAR_HIGHLIGHTS: readonly ReferenceReviewHighlight[] = [
  {
    productName: 'Fruity Tunes',
    productSlug: 'fruity-tunes',
    quote: 'I so expected it to taste awful but was totally surprised it was really good.',
    rating: 5,
  },
  {
    productName: 'Strawberry Milkshake',
    productSlug: 'strawberry-milkshake',
    quote: 'The chocolate was delicious and received it very quickly!',
    rating: 5,
  },
  {
    productName: 'Dubai Chocolate',
    productSlug: 'dubai-chocolate',
    quote: 'Even better while listening to (or playing) your fave music.',
    rating: 5,
  },
  {
    productName: 'Wavy Wafer',
    productSlug: 'wavy-wafer',
    quote: 'They are amazing.',
    rating: 5,
  },
  {
    productName: 'Fruity Tunes',
    productSlug: 'fruity-tunes',
    quote: 'I laughed so hard and so long that I could feel it in my chest the next day.',
    rating: 5,
  },
  {
    productName: 'Milk Chocolate',
    productSlug: 'milk-chocolate',
    quote: 'I personally love them — I can’t get enough of it.',
    rating: 5,
  },
];

export const REFERENCE_FAQS: readonly ReferenceFaqItem[] = [
  {
    question: 'Can I mix flavors in a bundle?',
    answer:
      'Yes. Choose chocolate, gummies or Silly Tabs, then mix flavors within that category. A chocolate bar and three gummy bags count toward separate offers.',
  },
  {
    question: 'How do I choose my free items?',
    answer:
      'Add four eligible items in one category to unlock one free, or seven to unlock three free. Open your bag to review your bundle discount.',
  },
  {
    question: 'What comes in each package?',
    answer:
      'Each classic chocolate bar has 15 pieces. Dubai Chocolate has 3 pieces. Silly Tabs come in packs of 3 tabs. Gummies are sold by the bag. Choose a flavor and open Ingredients for full label details. For adults 18 and over in the UK.',
  },
  {
    question: 'Where can I find lab results?',
    answer: 'Visit our lab reports page to read the certificates of analysis (COAs) for every flavor.',
    linkLabel: 'View Lab Reports (COAs)',
    linkTo: '/pages/coas',
  },
  {
    question: 'Where do you ship?',
    answer: 'We ship across the United Kingdom. Eligible orders of £60 or more qualify for free UK delivery.',
    linkLabel: 'Shipping Policy',
    linkTo: '/policies/shipping-policy',
  },
  {
    question: 'When will my order arrive?',
    answer:
      'Allow 1–3 business days for processing. Orders placed after noon may start processing the next business day. Standard UK delivery takes approximately 2 business days after dispatch, and tracking details are emailed once shipped.',
  },
  {
    question: 'Can I change my order or address?',
    answer:
      'Contact us as soon as possible at info@sillyfarms.co.uk. We can help with changes before your order is processed.',
    linkLabel: 'Contact Us',
    linkTo: '/pages/contact',
  },
];

export interface ReferencePolicyDocument {
  readonly slug: 'shipping-policy' | 'refund-policy' | 'privacy-policy' | 'terms-of-service';
  readonly title: string;
  readonly paragraphs: readonly string[];
}

export const REFERENCE_POLICIES: Readonly<Record<string, ReferencePolicyDocument>> = {
  'shipping-policy': {
    slug: 'shipping-policy',
    title: 'Shipping Policy',
    paragraphs: [
    "Shipping Policy (Silly Farms)",
    "Processing Times",
    "Orders typically process within 1–3 business days . Orders placed after noon may be processed the next business day.",
    "Shipping Methods & Rates",
    "We offer standard, expedited, and express options shown at checkout. Rates are calculated based on weight, destination, and carrier. Free shipping promotions apply as stated on-site.",
    "Delivery Estimates",
    "Estimated timelines (e.g., Standard: 2 business days , Expedited: 1 business day ) start after the order ships. These are estimates, not guarantees.",
    "Order Tracking",
    "You’ll receive a shipping confirmation email with tracking once your order ships. Tracking updates depend on the carrier.",
    "Addresses and Undeliverable Packages",
    "Ensure your shipping address is accurate. Undeliverable or refused packages may incur reshipment fees. We are not responsible for delays due to incorrect addresses.",
    "International Shipping",
    "If offered, duties, taxes, and customs fees are the customer’s responsibility unless otherwise noted. Customs processing may extend delivery times.",
    "Lost, Stolen, or Damaged in Transit",
    "Marked “Delivered”: check with household members and neighbors; contact the carrier.",
    "Damaged: keep packaging and contact us within 7 days with photos.",
    "We’ll assist with a claim and provide a replacement or refund when confirmed.",
    "Split Shipments & Backorders",
    "Items may ship separately. Backordered items will ship automatically when available.",
    "Restrictions",
    "Certain products may have shipping limitations due to size, weight, or regulations. Any restrictions will be noted on product pages.",
    "Contact",
    "Shipping inquiries: info@sillyfarms.co.uk"
],
  },
  'refund-policy': {
    slug: 'refund-policy',
    title: 'Refund Policy',
    paragraphs: [
    "We have a 30-day return policy, which means you have 30 days after receiving your item to request a return.",
    "To be eligible for a return, your item must be in the same condition that you received it, unworn or unused, with tags, and in its original packaging. You’ll also need the receipt or proof of purchase.",
    "To start a return, you can contact us at info@sillyfarms.co.uk .",
    "If your return is accepted, we’ll send you a return shipping label, as well as instructions on how and where to send your package. Items sent back to us without first requesting a return will not be accepted.",
    "You can always contact us for any return question at info@sillyfarms.co.uk .",
    "Damages and issues",
    "Please inspect your order upon reception and contact us immediately if the item is, damaged or if you receive the wrong item, so that we can evaluate the issue and make it right.",
    "Exceptions / non-returnable items",
    "Certain types of items cannot be returned, like perishable goods (such as food, flowers, or plants), Please get in touch if you have questions or concerns about your specific item.",
    "Exchanges",
    "The fastest way to ensure you get what you want is to return the item you have, and once the return is accepted, make a separate purchase for the new item.",
    "Refunds",
    "We will notify you once we’ve received and inspected your return, and let you know if the refund was approved or not. If approved, you’ll be automatically refunded on your original payment method within 10 business days. Please remember it can take some time for your bank or credit card company to process and post the refund too.",
    "If more than 15 business days have passed since we’ve approved your return, please contact us at info@sillyfarms.co.uk."
],
  },
  'privacy-policy': {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    paragraphs: [
    "Last updated: December 12, 2026",
    "Silly Farms operates this store and website, including all related information, content, features, tools, products and services, in order to provide you, the customer, with a curated shopping experience (the \"Services\"). Silly Farms is powered by Shopify, which enables us to provide the Services to you. This Privacy Policy describes how we collect, use, and disclose your personal information when you visit, use, or make a purchase or other transaction using the Services or otherwise communicate with us. If there is a conflict between our Terms of Service and this Privacy Policy, this Privacy Policy controls with respect to the collection, processing, and disclosure of your personal information.",
    "Please read this Privacy Policy carefully. By using and accessing any of the Services, you acknowledge that you have read this Privacy Policy and understand the collection, use, and disclosure of your information as described in this Privacy Policy.",
    "Personal Information We Collect or Process",
    "When we use the term \"personal information,\" we are referring to information that identifies or can reasonably be linked to you or another person. Personal information does not include information that is collected anonymously or that has been de-identified, so that it cannot identify or be reasonably linked to you. We may collect or process the following categories of personal information, including inferences drawn from this personal information, depending on how you interact with the Services, where you live, and as permitted or required by applicable law:",
    "Contact details including your name, address, billing address, shipping address, phone number, and email address.",
    "Financial information including credit card, debit card, and financial account numbers, payment card information, financial account information, transaction details, form of payment, payment confirmation and other payment details.",
    "Account information including your username, password, security questions, preferences and settings.",
    "Transaction information including the items you view, put in your cart, add to your wishlist, or purchase, return, exchange or cancel and your past transactions.",
    "Communications with us including the information you include in communications with us, for example, when sending a customer support inquiry.",
    "Device information including information about your device, browser, or network connection, your IP address, and other unique identifiers.",
    "Usage information including information regarding your interaction with the Services, including how and when you interact with or navigate the Services.",
    "Personal Information Sources",
    "We may collect personal information from the following sources:",
    "Directly from you including when you create an account, visit or use the Services, communicate with us, or otherwise provide us with your personal information;",
    "Automatically through the Services including from your device when you use our products or services or visit our websites, and through the use of cookies and similar technologies;",
    "From our service providers including when we engage them to enable certain technology and when they collect or process your personal information on our behalf;",
    "From our partners or other third parties.",
    "How We Use Your Personal Information",
    "Depending on how you interact with us or which of the Services you use, we may use personal information for the following purposes:",
    "Provide, Tailor, and Improve the Services. We use your personal information to provide you with the Services, including to perform our contract with you, to process your payments, to fulfill your orders, to remember your preferences and items you are interested in, to send notifications to you related to your account, to process purchases, returns, exchanges or other transactions, to create, maintain and otherwise manage your account, to arrange for shipping, to facilitate any returns and exchanges, to enable you to post reviews, and to create a customized shopping experience for you, such as recommending products related to your purchases. This may include using your personal information to better tailor and improve the Services.",
    "Marketing and Advertising. We use your personal information for marketing and promotional purposes, such as to send marketing, advertising and promotional communications by email, text message or postal mail, and to show you online advertisements for products or services on the Services or other websites, including based on items you previously have purchased or added to your cart and other activity on the Services.",
    "Security and Fraud Prevention. We use your personal information to authenticate your account, to provide a secure payment and shopping experience, detect, investigate or take action regarding possible fraudulent, illegal, unsafe, or malicious activity, protect public safety, and to secure our services. If you choose to use the Services and register an account, you are responsible for keeping your account credentials safe. We highly recommend that you do not share your username, password or other access details with anyone else.",
    "Communicating with You. We use your personal information to provide you with customer support, to be responsive to you, to provide effective services to you and to maintain our business relationship with you. If you contact us through WhatsApp or Telegram, your account name and number are visible to us and handled under those services' terms.",
    "Legal Reasons. We use your personal information to comply with applicable law or respond to valid legal process, including requests from law enforcement or government agencies, to investigate or participate in civil discovery, potential or actual litigation, or other adversarial legal proceedings, and to enforce or investigate potential violations of our terms or policies.",
    "How We Disclose Personal Information",
    "In certain circumstances, we may disclose your personal information to third parties for legitimate purposes subject to this Privacy Policy. Such circumstances may include:",
    "With Shopify, vendors and other third parties who perform services on our behalf (e.g. IT management, payment processing, data analytics, customer support, cloud storage, fulfillment and shipping).",
    "With business and marketing partners to provide marketing services and advertise to you. For example, we use Shopify to support personalized advertising with third-party services based on your online activity with different merchants and websites. Our business and marketing partners will use your information in accordance with their own privacy notices. Depending on where you reside, you may have a right to direct us not to share information about you to show you targeted advertisements and marketing based on your online activity with different merchants and websites.",
    "When you direct, request us or otherwise consent to our disclosure of certain information to third parties, such as to ship you products or through your use of social media widgets or login integrations.",
    "With our affiliates or otherwise within our corporate group.",
    "In connection with a business transaction such as a merger or bankruptcy, to comply with any applicable legal obligations (including to respond to subpoenas, search warrants and similar requests), to enforce any applicable terms of service or policies, and to protect or defend the Services, our rights, and the rights of our users or others.",
    "Relationship with Shopify",
    "The Services are hosted by Shopify, which collects and processes personal information about your access to and use of the Services in order to provide and improve the Services for you. Information you submit to the Services will be transmitted to and shared with Shopify as well as third parties that may be located in countries other than where you reside, in order to provide and improve the Services for you. In addition, to help protect, grow, and improve our business, we use certain Shopify enhanced features that incorporate data and information obtained from your interactions with our Store, along with other merchants and with Shopify. To provide these enhanced features, Shopify may make use of personal information collected about your interactions with our store, along with other merchants, and with Shopify. In these circumstances, Shopify is responsible for the processing of your personal information, including for responding to your requests to exercise your rights over use of your personal information for these purposes. To learn more about how Shopify uses your personal information and any rights you may have, you can visit the Shopify Consumer Privacy Policy . Depending on where you live, you may exercise certain rights with respect to your personal information here Shopify Privacy Portal Link .",
    "Third Party Websites and Links",
    "The Services may provide links to websites or other online platforms operated by third parties. If you follow links to sites not affiliated or controlled by us, you should review their privacy and security policies and other terms and conditions. We do not guarantee and are not responsible for the privacy or security of such sites, including the accuracy, completeness, or reliability of information found on these sites. Information you provide on public or semi-public venues, including information you share on third-party social networking platforms may also be viewable by other users of the Services and/or users of those third-party platforms without limitation as to its use by us or by a third party. Our inclusion of such links does not, by itself, imply any endorsement of the content on such platforms or of their owners or operators, except as disclosed on the Services.",
    "Children's Data",
    "The Services are not intended to be used by children, and we do not knowingly collect any personal information about children under the age of majority in your jurisdiction. If you are the parent or guardian of a child who has provided us with their personal information, you may contact us using the contact details set out below to request that it be deleted. As of the Effective Date of this Privacy Policy, we do not have actual knowledge that we \"share\" or \"sell\" (as those terms are defined in applicable law) personal information of individuals under 16 years of age.",
    "Security and Retention of Your Information",
    "Please be aware that no security measures are perfect or impenetrable, and we cannot guarantee \"perfect security.\" In addition, any information you send to us may not be secure while in transit. We recommend that you do not use unsecure channels to communicate sensitive or confidential information to us.",
    "How long we retain your personal information depends on different factors, such as whether we need the information to maintain your account, to provide you with Services, comply with legal obligations, resolve disputes or enforce other applicable contracts and policies.",
    "Your Rights and Choices",
    "Depending on where you live, you may have some or all of the rights listed below in relation to your personal information. However, these rights are not absolute, may apply only in certain circumstances and, in certain cases, we may decline your request as permitted by law.",
    "Right to Access / Know. You may have a right to request access to personal information that we hold about you.",
    "Right to Delete. You may have a right to request that we delete personal information we maintain about you.",
    "Right to Correct. You may have a right to request that we correct inaccurate personal information we maintain about you.",
    "Right of Portability. You may have a right to receive a copy of the personal information we hold about you and to request that we transfer it to a third party, in certain circumstances and with certain exceptions.",
    "Right to Opt out of Sale or Sharing for Targeted Advertising. Depending on where you reside, you may have a right to opt out of the \"sale\" or \"share\" of your personal information or to opt out of the processing of your personal information for purposes considered to be \"targeted advertising\", as defined in applicable privacy laws. Please note that if you visit our website with the Global Privacy Control opt-out preference signal enabled, depending on where you are, we will automatically treat this as a request to opt-out for the device and browser that you use to visit the website. If we are able to associate the device sending the signal to a Shopify account, we will apply the opt out request to the account as well. To learn more about Global Privacy Control, you can visit https://globalprivacycontrol.org/. Other than the Global Privacy Control, we do not recognize other \"Do Not Track\" signals that may be sent from your web browser or device.",
    "Managing Communication Preferences. We may send you promotional emails, and you may opt out of receiving these at any time by using the unsubscribe option displayed in our emails to you. If you opt out, we may still send you non-promotional emails, such as those about your account or orders that you have made.",
    "You may exercise any of these rights where indicated on the Services or by contacting us using the contact details provided below. To learn more about how Shopify uses your personal information and any rights you may have, including rights related to data processed by Shopify, you can visit https://privacy.shopify.com/en.",
    "We will not discriminate against you for exercising any of these rights. We may need to verify your identity before we can process your requests, as permitted or required under applicable law. In accordance with applicable laws, you may designate an authorized agent to make requests on your behalf to exercise your rights. Before accepting such a request from an agent, we will require that the agent provide proof you have authorized them to act on your behalf, and we may need you to verify your identity directly with us. We will respond to your request in a timely manner as required under applicable law.",
    "Complaints",
    "If you have complaints about how we process your personal information, please contact us using the contact details provided below. Depending on where you live, you may have the right to appeal our decision by contacting us using the contact details set out below, or lodge your complaint with your local data protection authority.",
    "International Transfers",
    "Please note that we may transfer, store and process your personal information outside the country you live in.",
    "If we transfer your personal information out of the European Economic Area or the United Kingdom, we will rely on recognized transfer mechanisms like the European Commission's Standard Contractual Clauses, or any equivalent contracts issued by the relevant competent authority of the UK, as relevant, unless the data transfer is to a country that has been determined to provide an adequate level of protection.",
    "Changes to This Privacy Policy",
    "We may update this Privacy Policy from time to time, including to reflect changes to our practices or for other operational, legal, or regulatory reasons. We will post the revised Privacy Policy on this website, update the \"Last updated\" date and provide notice as required by applicable law.",
    "Recent Purchase Notices",
    "We display anonymized notices of recent purchases (product and general location only). No personal information is shown. Customers can opt out at checkout by ticking \"Do not include my purchase in public recent-order notices.\"",
    "Contact",
    "Should you have any questions about our privacy practices or this Privacy Policy, or if you would like to exercise any of the rights available to you, please email us at info@sillyfarms.co.uk. You can find our other contact details on our contact information policy."
],
  },
  'terms-of-service': {
    slug: 'terms-of-service',
    title: 'Terms of Service',
    paragraphs: [
    "OVERVIEW",
    "Welcome to Silly Farms! The terms “we”, “us” and “our” refer to Silly Farms. Silly Farms operates this store and website, including all related information, content, features, tools, products and services in order to provide you, the customer, with a curated shopping experience (the “Services”). Silly Farms is powered by Shopify, which enables us to provide the Services to you.",
    "The below terms and conditions, together with any policies referenced herein (these “Terms of Service” or “Terms”) describe your rights and responsibilities when you use the Services.",
    "Please read these Terms of Service carefully, as they include important information about your legal rights and cover areas such as warranty disclaimers and limitations of liability.",
    "By visiting, interacting with or using our Services, you agree to be bound by these Terms of Service and our Privacy Policy. If you do not agree to these Terms of Service or Privacy Policy, you should not use or access our Services.",
    "SECTION 1 - ACCESS AND ACCOUNT",
    "By agreeing to these Terms of Service, you represent that you are at least the age of majority in your state or province of residence, and you have given us your consent to allow any of your minor dependents to use the Services on devices you own, purchase or manage.",
    "To use the Services, including accessing or browsing our online stores or purchasing any of the products or services we offer, you may be asked to provide certain information, such as your email address, billing, payment, and shipping information. You represent and warrant that all the information you provide in our stores is correct, current and complete and that you have all rights necessary to provide this information.",
    "You are solely responsible for maintaining the security of your account credentials and for all of your account activity. You may not transfer, sell, assign, or license your account to any other person.",
    "SECTION 2 - OUR PRODUCTS",
    "We have made every effort to provide an accurate representation of our products and services in our online stores. However, please note that colors or product appearance may differ from how they may appear on your screen due to the type of device you use to access the store and your device settings and configuration.",
    "We do not warrant that the appearance or quality of any products or services purchased by you will meet your expectations or be the same as depicted or rendered in our online stores.",
    "All descriptions of products are subject to change at any time without notice at our sole discretion. We reserve the right to discontinue any product at any time and may limit the quantities of any products that we offer to any person, geographic region or jurisdiction, on a case-by-case basis.",
    "SECTION 3 - ORDERS",
    "When you place an order, you are making an offer to purchase. Silly Farms reserves the right to accept or decline your order for any reason at its discretion. Your order is not accepted until Silly Farms confirms acceptance. We must receive and process your payment before your order is accepted. Please review your order carefully before submitting, as Silly Farms may be unable to accommodate cancellation requests after an order is accepted. In the event that we do not accept, make a change to, or cancel an order, we will attempt to notify you by contacting the e‑mail, billing address, and/or phone number provided at the time the order was made.",
    "Your purchases are subject to return or exchange solely in accordance with our Refund Policy.",
    "You represent and warrant that your purchases are for your own personal or household use and not for commercial resale or export.",
    "SECTION 4 - PRICES AND BILLING",
    "Prices, discounts and promotions are subject to change without notice. The price charged for a product or service will be the price in effect at the time the order is placed and will be set out in your order confirmation email. Unless otherwise expressly stated, posted prices do not include taxes, shipping, handling, customs or import charges.",
    "Prices posted in our online stores may be different from prices offered in physical stores or in online or other stores operated by third parties. We may offer, from time to time, promotions on the Services that may affect pricing and that are governed by terms and conditions separate from these Terms. If there is a conflict between the terms for a promotion and these Terms, the promotion terms will govern.",
    "You agree to provide current, complete and accurate purchase, payment and account information for all purchases made at our stores. You agree to promptly update your account and other information, including your email address, credit card numbers and expiration dates, so that we can complete your transactions and contact you as needed.",
    "You represent and warrant that (i) the credit card information you provide is true, correct, and complete, (ii) you are duly authorized to use such credit card for the purchase, (iii) charges incurred by you will be honored by your credit card company, and (iv) you will pay charges incurred by you at the posted prices, including shipping and handling charges and all applicable taxes, if any.",
    "SECTION 5 - SHIPPING AND DELIVERY",
    "We are not liable for shipping and delivery delays. All delivery times are estimates only and are not guaranteed. We are not responsible for delays caused by shipping carriers, customs processing, or events outside our control. Once we transfer products to the carrier, title and risk of loss passes to you.",
    "SECTION 6 - INTELLECTUAL PROPERTY",
    "Our Services, including but not limited to all trademarks, brands, text, displays, images, graphics, product reviews, video, and audio, and the design, selection, and arrangement thereof, are owned by Silly Farms, its affiliates or licensors and are protected by U.S. and foreign patent, copyright and other intellectual property laws.",
    "These Terms permit you to use the Services for your personal, non-commercial use only. You must not reproduce, distribute, modify, create derivative works of, publicly display, publicly perform, republish, download, store, or transmit any of the material on the Services without our prior written consent. Except as expressly provided herein, nothing in these Terms grants or shall be construed as granting a license or other rights to you under any patent, trademark, copyright, or other intellectual property of Silly Farms, Shopify or any third party. Unauthorized use of the Services may be a violation of federal and state intellectual property laws. All rights not expressly granted herein are reserved by Silly Farms.",
    "Silly Farms’s names, logos, product and service names, designs, and slogans are trademarks of Silly Farms or its affiliates or licensors. You must not use such trademarks without the prior written permission of Silly Farms. Shopify’s name, logo, product and service names, designs and slogans are trademarks of Shopify. All other names, logos, product and service names, designs, and slogans on the Services are the trademarks of their respective owners.",
    "SECTION 7 - OPTIONAL TOOLS",
    "You may be provided with access to customer tools offered by third parties as part of the Services, which we neither monitor nor have any control nor input.",
    "You acknowledge and agree that we provide access to such tools “as is” and “as available” without any warranties, representations or conditions of any kind and without any endorsement. We shall have no liability whatsoever arising from or relating to your use of optional third-party tools.",
    "Any use by you of the optional tools offered through the site is entirely at your own risk and discretion and you should ensure that you are familiar with and approve of the terms on which tools are provided by the relevant third-party provider(s).",
    "We may also, in the future, offer new features through the Services (including the release of new tools and resources). Such new features shall also be deemed part of the Services and are subject to these Terms of Service.",
    "SECTION 8 - THIRD-PARTY LINKS",
    "The Services may contain materials and hyperlinks to websites provided or operated by third parties (including any embedded third party functionality). We are not responsible for examining or evaluating the content or accuracy of any third-party materials or websites you choose to access. If you decide to leave the Services to access these materials or third party sites, you do so at your own risk.",
    "We are not liable for any harm or damages related to your access of any third-party websites, or your purchase or use of any products, services, resources, or content on any third-party websites. Please review carefully the third-party's policies and practices and make sure you understand them before you engage in any transaction. Complaints, claims, concerns, or questions regarding third-party products and services should be directed to the third-party.",
    "SECTION 9 - RELATIONSHIP WITH SHOPIFY",
    "Silly Farms is powered by Shopify, which enables us to provide the Services to you. However, any sales and purchases you make in our Store are made directly with Silly Farms. By using the Services, you acknowledge and agree that Shopify is not responsible for any aspect of any sales between you and Silly Farms, including any injury, damage, or loss resulting from purchased products and services. You hereby expressly release Shopify and its affiliates from all claims, damages, and liabilities arising from or related to your purchases and transactions with Silly Farms.",
    "SECTION 10 - PRIVACY POLICY",
    "All personal information we collect through the Services is subject to our Privacy Policy, which can be viewed here , and certain personal information may be subject to Shopify’s Privacy Policy, which can be viewed here . By using the Services, you acknowledge that you have read these privacy policies.",
    "Because the Services are hosted by Shopify, Shopify collects and processes personal information about your access to and use of the Services in order to provide and improve the Services for you. Information you submit to the Services will be transmitted to and shared with Shopify as well as third parties that may be located in other countries than where you reside, in order to provide services to you. Review our privacy policy for more details on how we, Shopify, and our partners use your personal information.",
    "SECTION 11 - FEEDBACK",
    "If you submit, upload, post, email, or otherwise transmit any ideas, suggestions, feedback, reviews, proposals, plans, or other content (collectively, “Feedback”), you grant us a perpetual, worldwide, sublicensable, royalty-free license to use, reproduce, modify, publish, distribute and display such Feedback in any medium for any purpose, including for commercial use. We may, for example, use our rights under this license to operate, provide, evaluate, enhance, improve and promote the Services and to perform our obligations and exercise our rights under the Terms of Service.",
    "You also represent and warrant that: (i) you own or have all necessary rights to all Feedback; (ii) you have disclosed any compensation or incentives received in connection with your submission of Feedback; and (iii) your Feedback will comply with these Terms. We are and shall be under no obligation (1) to maintain your Feedback in confidence; (2) to pay compensation for your Feedback; or (3) to respond to your Feedback.",
    "We may, but have no obligation to, monitor, edit or remove Feedback that we determine in our sole discretion to be unlawful, offensive, threatening, libelous, defamatory, pornographic, obscene or otherwise objectionable or violates any party’s intellectual property or these Terms of Service.",
    "You agree that your Feedback will not violate any right of any third-party, including copyright, trademark, privacy, personality or other personal or proprietary right. You further agree that your Feedback will not contain libelous or otherwise unlawful, abusive or obscene Feedback, or contain any computer virus or other malware that could in any way affect the operation of the Services or any related website. You may not use a false email address, pretend to be someone other than yourself, or otherwise mislead us or third-parties as to the origin of any Feedback. You are solely responsible for any Feedback you make and its accuracy. We take no responsibility and assume no liability for any Feedback posted by you or any third-party.",
    "SECTION 12 - ERRORS, INACCURACIES AND OMISSIONS",
    "Occasionally there may be information on or in the Services that contain typographical errors, inaccuracies or omissions that may relate to product descriptions, pricing, promotions, offers, product shipping charges, transit times and availability. We reserve the right to correct any errors, inaccuracies or omissions, and to change or update information or cancel orders if any information is inaccurate at any time without prior notice (including after you have submitted your order).",
    "SECTION 13 - PROHIBITED USES",
    "You may access and use the Services for lawful purposes only. You may not access or use the Services, directly or indirectly: (a) for any unlawful or malicious purpose; (b) to violate any international, federal, provincial or state regulations, rules, laws, or local ordinances; (c) to infringe upon or violate our intellectual property rights or the intellectual property rights of others; (d) to harass, abuse, insult, harm, defame, slander, disparage, intimidate, or harm any of our employees or any other person; (e) to transmit false or misleading information; (f) to send, knowingly receive, upload, download, use, or re-use any material that does not comply with the these Terms; (g) to transmit, or procure the sending of, any advertising or promotional material, including any “junk mail,” “chain letter,” “spam,” or any other similar solicitation; (h) to impersonate or attempt to impersonate any other person or entity; or (i) to engage in any other conduct that restricts or inhibits anyone's use or enjoyment of the Services, or which, as determined by us, may harm Silly Farms, Shopify or users of the Services, or expose them to liability.",
    "In addition, you agree not to: (a) upload or transmit viruses or any other type of malicious code that will or may be used in any way that will affect the functionality or operation of the Services; (b) reproduce, duplicate, copy, sell, resell or exploit any portion of the Services; (c) collect or track the personal information of others; (d) spam, phish, pharm, pretext, spider, crawl, or scrape; or (e) interfere with or circumvent the security features of the Services or any related website, other websites, or the Internet. We reserve the right to suspend, disable, or terminate your account at any time, without notice, if we determine that you have violated any part of these Terms.",
    "SECTION 14 - TERMINATION",
    "We may terminate this agreement or your access to the Services (or any part thereof) in our sole discretion at any time without notice, and you will remain liable for all amounts due up to and including the date of termination.",
    "The following sections will continue to apply following any termination: Intellectual Property, Feedback, Termination, Disclaimer of Warranties, Limitation of Liability, Indemnification, Severability, Waiver; Entire Agreement, Assignment, Governing Law, Privacy Policy, and any other provisions that by their nature should survive termination.",
    "SECTION 15 - DISCLAIMER OF WARRANTIES",
    "The information presented on or through the Services is made available solely for general information purposes. We do not warrant the accuracy, completeness, or usefulness of this information. Any reliance you place on such information is strictly at your own risk. We disclaim all liability and responsibility arising from any reliance placed on such materials by you or any other visitor to the Services, or by anyone who may be informed of any of its contents.",
    "EXCEPT AS EXPRESSLY STATED BY Silly Farms, THE SERVICES AND ALL PRODUCTS OFFERED THROUGH THE SERVICES ARE PROVIDED 'AS IS' AND 'AS AVAILABLE' FOR YOUR USE, WITHOUT ANY REPRESENTATION, WARRANTIES OR CONDITIONS OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING ALL IMPLIED WARRANTIES OR CONDITIONS OF MERCHANTABILITY, MERCHANTABLE QUALITY, FITNESS FOR A PARTICULAR PURPOSE, DURABILITY, TITLE, AND NON-INFRINGEMENT. WE DO NOT GUARANTEE, REPRESENT OR WARRANT THAT YOUR USE OF THE SERVICES WILL BE UNINTERRUPTED, TIMELY, SECURE OR ERROR-FREE. SOME JURISDICTIONS LIMIT OR DO NOT ALLOW THE DISCLAIMER OF IMPLIED OR OTHER WARRANTIES SO THE ABOVE DISCLAIMER MAY NOT APPLY TO YOU.",
    "SECTION 16 - LIMITATION OF LIABILITY",
    "TO THE FULLEST EXTENT PROVIDED BY LAW, IN NO CASE SHALL Silly Farms, OUR PARTNERS, DIRECTORS, OFFICERS, EMPLOYEES, AFFILIATES, AGENTS, CONTRACTORS, SERVICE PROVIDERS OR LICENSORS, OR THOSE OF SHOPIFY AND ITS AFFILIATES, BE LIABLE FOR ANY INJURY, LOSS, CLAIM, OR ANY DIRECT, INDIRECT, INCIDENTAL, PUNITIVE, SPECIAL, OR CONSEQUENTIAL DAMAGES OF ANY KIND, INCLUDING, WITHOUT LIMITATION, LOST PROFITS, LOST REVENUE, LOST SAVINGS, LOSS OF DATA, REPLACEMENT COSTS, OR ANY SIMILAR DAMAGES, WHETHER BASED IN CONTRACT, TORT (INCLUDING NEGLIGENCE), STRICT LIABILITY OR OTHERWISE, ARISING FROM YOUR USE OF ANY OF THE SERVICES OR ANY PRODUCTS PROCURED USING THE SERVICES, OR FOR ANY OTHER CLAIM RELATED IN ANY WAY TO YOUR USE OF THE SERVICES OR ANY PRODUCT, INCLUDING, BUT NOT LIMITED TO, ANY ERRORS OR OMISSIONS IN ANY CONTENT, OR ANY LOSS OR DAMAGE OF ANY KIND INCURRED AS A RESULT OF THE USE OF THE SERVICES OR ANY CONTENT (OR PRODUCT) POSTED, TRANSMITTED, OR OTHERWISE MADE AVAILABLE VIA THE SERVICES, EVEN IF ADVISED OF THEIR POSSIBILITY.",
    "SECTION 17 - INDEMNIFICATION",
    "You agree to indemnify, defend and hold harmless Silly Farms, Shopify, and our affiliates, partners, officers, directors, employees, agents, contractors, licensors, and service providers from any losses, damages, liabilities or claims, including reasonable attorneys’ fees, payable to any third party due to or arising out of (1) your breach of these Terms of Service or the documents they incorporate by reference, (2) your violation of any law or the rights of a third party, or (3) your access to and use of the Services.",
    "We will notify you of any indemnifiable claim, provided that a failure to promptly notify will not relieve you of your obligations unless you are materially prejudiced. We may control the defense and settlement of such claim at your expense, including choice of counsel, but will not settle any claim requiring non-monetary obligations from you without your consent (not to be unreasonably withheld). You will cooperate in the defense of indemnified claims, including by providing relevant documents.",
    "SECTION 18 - SEVERABILITY",
    "In the event that any provision of these Terms of Service is determined to be unlawful, void or unenforceable, such provision shall nonetheless be enforceable to the fullest extent permitted by applicable law, and the unenforceable portion shall be deemed to be severed from these Terms of Service, such determination shall not affect the validity and enforceability of any other remaining provisions.",
    "SECTION 19 - WAIVER; ENTIRE AGREEMENT",
    "The failure of us to exercise or enforce any right or provision of these Terms of Service shall not constitute a waiver of such right or provision.",
    "These Terms of Service and any policies or operating rules posted by us on this site or in respect to the Service constitutes the entire agreement and understanding between you and us and governs your use of the Service, superseding any prior or contemporaneous agreements, communications and proposals, whether oral or written, between you and us (including, but not limited to, any prior versions of the Terms of Service).",
    "Any ambiguities in the interpretation of these Terms of Service shall not be construed against the drafting party.",
    "SECTION 20 - ASSIGNMENT",
    "You may not delegate, transfer or assign this Agreement or any of your rights or obligations under these Terms without our prior written consent, and any such attempt will be null and void. We may transfer, assign, or delegate these Terms and our rights and obligations without consent or notice to you.",
    "SECTION 21 - GOVERNING LAW",
    "These Terms of Service and any separate agreements whereby we provide you Services shall be governed by and construed in accordance with the federal and state or territorial courts in the jurisdiction where Silly Farms is headquartered. You and Silly Farms consent to venue and personal jurisdiction in such courts.",
    "SECTION 22 - HEADINGS",
    "The headings used in this agreement are included for convenience only and will not limit or otherwise affect these Terms.",
    "SECTION 23 - CHANGES TO TERMS OF SERVICE",
    "You can review the most current version of the Terms of Service at any time on this page.",
    "We reserve the right, in our sole discretion, to update, change, or replace any part of these Terms of Service by posting updates and changes to our website. It is your responsibility to check our website periodically for changes. We will notify you of any material changes to these Terms in accordance with applicable law, and such changes will be effective on the date specified in the notice. Your continued use of or access to the Services following the posting of any changes to these Terms of Service constitutes acceptance of those changes.",
    "SECTION 24 - CONTACT INFORMATION",
    "Questions about the Terms of Service should be sent to us at info@sillyfarms.co.uk."
],
  },
};
