import { peticion } from './cliente';

export interface VinculoRaven {
  id: number;
  codigo: string;
  url: string;
}

export interface PrevisualizacionRaven {
  vinculo: VinculoRaven;
  revision: string;
  origen: string;
  diferencias: { campo: string; antes: string; despues: string }[];
}

const bancoRuta = (banco: string) => '/api/v1/raven/bancos/' + encodeURIComponent(banco);
const ensayoRuta = (banco: string, id: string) => bancoRuta(banco) + '/ensayos/' + encodeURIComponent(id);

export const apiRaven = {
  vinculos: (banco: string) => peticion<Record<string, VinculoRaven>>('GET', bancoRuta(banco)),
  crear: (banco: string, id: string) => peticion<VinculoRaven>('POST', ensayoRuta(banco, id)),
  previsualizar: (banco: string, id: string) =>
    peticion<PrevisualizacionRaven>('POST', ensayoRuta(banco, id) + '/previsualizacion'),
  actualizar: (banco: string, id: string, { revision, origen }: PrevisualizacionRaven) =>
    peticion<VinculoRaven>('PUT', ensayoRuta(banco, id), { revision, origen }),
};
