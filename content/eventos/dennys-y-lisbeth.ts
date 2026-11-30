import type { Regalo } from "@/lib/esquema-evento";
import { esquemaEvento } from "@/lib/esquema-evento";

// Lista de regalos de la invitación final (la del prototipo de Dennys). Para cambiarla basta editar este arreglo:
// `categoria` alimenta el filtro, `imagen` es la foto y `detalle` va entre paréntesis bajo el nombre.
// precio 0: son artículos físicos; no hay monto que enviar (la reserva solo evita que se repita).
const foto = (n: string) => `/assets/invitacion-final/regalo-${n}.webp`;
const regalos: Regalo[] = [
  { id: "panales", categoria: "panales", tipo: "producto", precio: 0, imagen: foto("06"), nombre: { es: "Pañales", en: "Diapers" }, detalle: { es: "Talla RN–P", en: "Size NB–S" }, imagenAlt: { es: "Paquete de pañales para recién nacido", en: "Pack of newborn diapers" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=pa%C3%B1ales%20reci%C3%A9n%20nacido" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/pa%C3%B1ales%20reci%C3%A9n%20nacido?_q=pa%C3%B1ales%20reci%C3%A9n%20nacido&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/pa%C3%B1ales%20reci%C3%A9n%20nacido?_q=pa%C3%B1ales%20reci%C3%A9n%20nacido&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/pa%C3%B1ales%20reci%C3%A9n%20nacido?_q=pa%C3%B1ales%20reci%C3%A9n%20nacido&map=ft" }] },
  { id: "biberones", categoria: "alimentacion", tipo: "producto", precio: 0, imagen: foto("07"), nombre: { es: "Biberones", en: "Baby bottles" }, detalle: { es: "Set de 2", en: "Set of 2" }, imagenAlt: { es: "Set de dos biberones", en: "Set of two baby bottles" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=biberones" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/biberones?_q=biberones&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/biberones?_q=biberones&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/biberones?_q=biberones&map=ft" }] },
  { id: "body", categoria: "ropa", tipo: "producto", precio: 0, imagen: foto("08"), nombre: { es: "Body o enterizo", en: "Bodysuit or onesie" }, detalle: { es: "Talla 0–3 meses", en: "Size 0–3 months" }, imagenAlt: { es: "Body de bebé color crema", en: "Cream-colored baby bodysuit" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=body%20beb%C3%A9%200-3%20meses" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/body%20beb%C3%A9%200-3%20meses?_q=body%20beb%C3%A9%200-3%20meses&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/body%20beb%C3%A9%200-3%20meses?_q=body%20beb%C3%A9%200-3%20meses&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/body%20beb%C3%A9%200-3%20meses?_q=body%20beb%C3%A9%200-3%20meses&map=ft" }] },
  { id: "toallitas", categoria: "higiene", tipo: "producto", precio: 0, imagen: foto("09"), nombre: { es: "Toallitas húmedas", en: "Baby wipes" }, detalle: { es: "Paquete grande", en: "Large pack" }, imagenAlt: { es: "Paquete grande de toallitas húmedas", en: "Large pack of baby wipes" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=toallitas%20h%C3%BAmedas" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/toallitas%20h%C3%BAmedas?_q=toallitas%20h%C3%BAmedas&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/toallitas%20h%C3%BAmedas?_q=toallitas%20h%C3%BAmedas&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/toallitas%20h%C3%BAmedas?_q=toallitas%20h%C3%BAmedas&map=ft" }] },
  { id: "toalla", categoria: "higiene", tipo: "producto", precio: 0, imagen: foto("10"), nombre: { es: "Toalla con capucha", en: "Hooded towel" }, detalle: { es: "Para bebé", en: "For baby" }, imagenAlt: { es: "Toalla de bebé con capucha", en: "Hooded baby towel" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=toalla%20con%20capucha%20beb%C3%A9" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/toalla%20con%20capucha%20beb%C3%A9?_q=toalla%20con%20capucha%20beb%C3%A9&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/toalla%20con%20capucha%20beb%C3%A9?_q=toalla%20con%20capucha%20beb%C3%A9&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/toalla%20con%20capucha%20beb%C3%A9?_q=toalla%20con%20capucha%20beb%C3%A9&map=ft" }] },
  { id: "manta", categoria: "accesorios", tipo: "producto", precio: 0, imagen: foto("11"), nombre: { es: "Manta para bebé", en: "Baby blanket" }, detalle: { es: "Suave y abrigadora", en: "Soft and warm" }, imagenAlt: { es: "Manta suave para bebé con lazo verde", en: "Soft baby blanket with a green bow" }, tiendas: [{ farmacia: "fybeca", url: "https://www.fybeca.com/search?q=manta%20beb%C3%A9" }, { farmacia: "pharmacys", url: "https://www.pharmacys.com.ec/manta%20beb%C3%A9?_q=manta%20beb%C3%A9&map=ft" }, { farmacia: "cruz-azul", url: "https://www.farmaciascruzazul.ec/manta%20beb%C3%A9?_q=manta%20beb%C3%A9&map=ft" }, { farmacia: "medicity", url: "https://www.farmaciasmedicity.com/manta%20beb%C3%A9?_q=manta%20beb%C3%A9&map=ft" }] },
];

export default esquemaEvento.parse({
  slug: "dennys-y-lisbeth", tipo: "baby_shower", padres: "Dennys y Lisbeth",
  plantilla: "invitacion-final", idioma: "es", regalos,
  fecha: "2026-12-31T14:00:00-05:00", lugar: "Barrio La Loma",
  // Enlace del botón "Ver ubicación" (el del prototipo). Cambiar aquí si cambia el lugar.
  mapa: "https://www.google.com/maps/search/?api=1&query=Barrio+La+Loma",
  // Entrega de los regalos: "evento" = llevarlos el día del baby shower (o comprarlos en línea, recogerlos y traerlos).
  // Para pedir envío a una dirección: modo "direccion" y la dirección en la variable de servidor ENTREGA_DIRECCION_DENNYS_Y_LISBETH
  // (no se escribe aquí; ver docs/DESPLIEGUE.md). Solo se muestra después de reservar.
  entrega: { modo: "evento" },
  // Aportes en dinero (tarjeta "Aporte para el bebé"): Deuna QR → transferencia → PayPal. PayPal es solo un enlace público. Los datos de transferencia no van en la página: se piden al tocar "Mostrar datos".
  aportes: {
    paypal: "https://paypal.me/dennyshd",
  },
  // Galería "Nuestra dulce espera": pies del original. Al llegar las fotos (docs/galeria.md) se añade `imagen` a cada una.
  galeria: [
    { pie: { es: "Un primer vistazo a nuestro bebé", en: "A first glimpse of our baby" } },
    { pie: { es: "Dennys y Lisbeth en esta espera", en: "Dennys & Lisbeth during this wait" } },
    { pie: { es: "Momentos para recordar", en: "Moments to remember" } },
  ],
  titulo: { es: "Baby Shower & Revelación", en: "Baby Shower & Gender Reveal" },
  saludo: { es: "¡Hola,", en: "Hello," }, bebe: { es: "BEBÉ!", en: "BABY!" },
  frase: { es: "Una dulce espera, un amor inmenso.", en: "A sweet anticipation, a boundless love." },
  subfrase: { es: "Acompáñanos a celebrar la llegada de nuestro bebé", en: "Join us to celebrate the arrival of our baby" },
  cierre: { es: "¡Te esperamos con mucho cariño!", en: "We can’t wait to celebrate with you!" },
});
