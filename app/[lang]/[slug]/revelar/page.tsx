import { notFound } from "next/navigation";
import { buscarEvento } from "@/lib/eventos";
import { diccionarios, esIdioma } from "@/lib/diccionarios";
import { Revelador } from "@/components/revelador";
export const dynamic = "force-dynamic";
export const metadata = {robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function Pagina({params}:{params:Promise<{lang:string;slug:string}>}) {
 const {lang,slug} = await params;
 if(!esIdioma(lang) || !buscarEvento(slug)) notFound();
 return <Revelador slug={slug} t={diccionarios[lang]}/>;
}
