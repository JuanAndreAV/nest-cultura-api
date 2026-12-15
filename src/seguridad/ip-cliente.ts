import type { Request } from 'express';

/**
 * IP real del visitante.
 *
 * La API corre en Firebase App Hosting, detrás del balanceador de carga externo de
 * Google, que agrega a X-Forwarded-For "<ip del cliente>,<ip del balanceador>".
 * Lo que esté más a la izquierda lo pudo escribir el propio cliente (falsificable),
 * por eso se toma la penúltima entrada y no la primera.
 *
 * Si algún día el dominio pasa por el proxy de Cloudflare, hay que leer
 * CF-Connecting-IP (y aceptar solo peticiones que vengan de las IP de Cloudflare).
 */
export function ipCliente(req: Request): string {
  const cabecera = req.headers['x-forwarded-for'];
  const lista = (Array.isArray(cabecera) ? cabecera.join(',') : cabecera ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return lista.at(-2) ?? lista.at(-1) ?? req.socket?.remoteAddress ?? req.ip ?? 'desconocida';
}
