import { products } from "./data.js";

const normalize = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const singular = (word) => {
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
};

export const normalizeCategory = (category) => singular(normalize(category));

export const parseRamGB = (ram) => {
  if (typeof ram !== "string") return null;
  const match = ram.trim().match(/^(\d+(?:\.\d+)?)\s*gb$/i);
  return match ? Number(match[1]) : null;
};

export const toStoreRecord = (product) => ({
  ...product,
  currency: "INR",
  inStock: product.stock > 0,
});

export const searchProducts = (productName, catalogue = products) => {
  const query = normalize(productName);
  if (!query) return [];

  const exact = catalogue.filter((p) => normalize(p.name) === query);
  if (exact.length) return exact.map(toStoreRecord);

  return catalogue
    .filter((p) => {
      const name = normalize(p.name);
      return name.includes(query) || query.includes(name);
    })
    .map(toStoreRecord);
};

export const filterProducts = ({ category, maxPrice, minRamGB } = {}, catalogue = products) => {
  const wantedCategory = category === undefined ? null : normalizeCategory(category);

  return catalogue
    .filter((p) => wantedCategory === null || normalizeCategory(p.category) === wantedCategory)
    .filter((p) => maxPrice === undefined || p.price <= maxPrice)
    .filter((p) => {
      if (minRamGB === undefined) return true;
      const ram = parseRamGB(p.ram);
      return ram !== null && ram >= minRamGB;
    })
    .map(toStoreRecord);
};

export const lookupProduct = (productName, catalogue = products) => {
  const matches = searchProducts(productName, catalogue);
  if (!matches.length) {
    return {
      found: false,
      query: productName,
      message: `No product matching "${productName}" exists in the store catalogue.`,
    };
  }
  return { found: true, query: productName, count: matches.length, products: matches };
};

export const checkStock = (productName, catalogue = products) => {
  const lookup = lookupProduct(productName, catalogue);
  if (!lookup.found) return lookup;

  return {
    ...lookup,
    products: lookup.products.map(({ name, price, currency, stock, inStock }) => ({
      name,
      price,
      currency,
      stock,
      inStock,
      availability: inStock ? `In stock (${stock} units)` : "Out of stock - not available to buy now",
    })),
  };
};

export const calculateTotal = ({ productNames, budget }, catalogue = products) => {
  const items = [];
  const notFound = [];
  const ambiguous = [];

  for (const name of productNames) {
    const matches = searchProducts(name, catalogue);
    if (matches.length === 0) notFound.push(name);
    else if (matches.length > 1) ambiguous.push({ query: name, matches: matches.map((p) => p.name) });
    else items.push(matches[0]);
  }

  const total = items.reduce((sum, p) => sum + p.price, 0);
  const outOfStockItems = items.filter((p) => !p.inStock).map((p) => p.name);
  const hasBudget = budget !== undefined;

  return {
    currency: "INR",
    items: items.map(({ name, price, stock, inStock }) => ({ name, price, stock, inStock })),
    total,
    complete: notFound.length === 0 && ambiguous.length === 0,
    notFound,
    ambiguous,
    outOfStockItems,
    allInStock: outOfStockItems.length === 0,
    budget: hasBudget ? budget : null,
    withinBudget: hasBudget ? total <= budget : null,
    remainingBudget: hasBudget ? Math.max(0, budget - total) : null,
    overBudgetBy: hasBudget ? Math.max(0, total - budget) : null,
  };
};
