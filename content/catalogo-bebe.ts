import type { Regalo } from "@/lib/esquema-evento";
const productos = [
 ["panales", "Pañales", "Diapers", 35], ["toallitas", "Toallitas", "Baby wipes", 25],
 ["coche", "Coche", "Stroller", 180], ["silla-auto", "Silla de auto", "Car seat", 150],
 ["moises", "Moisés", "Bassinet", 120], ["monitor", "Monitor", "Baby monitor", 70],
 ["banera", "Bañera", "Baby bath", 30], ["extractor", "Extractor de leche", "Breast pump", 90],
 ["ropa", "Ropa 0–3 meses", "Clothes 0–3 months", 40], ["mochila", "Mochila pañalera", "Diaper bag", 45],
] as const;
export const catalogoBebe: Regalo[] = productos.map(([id, es, en, precio]) => ({id, nombre:{es,en}, precio, tipo:"producto", amazon:`https://www.amazon.com/s?k=${encodeURIComponent(en)}`}));
catalogoBebe.push({id:"aporte", nombre:{es:"Aporte para el bebé",en:"A gift for baby"},precio:0,tipo:"efectivo"});
