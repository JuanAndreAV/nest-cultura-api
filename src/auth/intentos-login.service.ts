import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

const MAX_FALLOS = 5;
const VENTANA_MS = 15 * 60 * 1000;   // fallos contados en los últimos 15 minutos
const BLOQUEO_MS = 15 * 60 * 1000;   // bloqueo tras superar el máximo

interface Registro { fallos: number[]; bloqueadoHasta: number }

/**
 * Bloqueo temporal tras varios intentos fallidos de inicio de sesión.
 *
 * La clave es usuario + IP: frena la fuerza bruta contra una cuenta, sin que un
 * atacante desde otra red pueda dejar bloqueada la cuenta de un funcionario.
 * El límite por IP (ThrottlerIpGuard) frena a quien prueba muchas cuentas.
 *
 * Vive en memoria: con varias instancias de la API cada una lleva su propia cuenta
 * (el límite efectivo se multiplica por el número de instancias, sigue siendo útil).
 */
@Injectable()
export class IntentosLoginService {
  private readonly logger = new Logger('IntentosLogin');
  private readonly registros = new Map<string, Registro>();

  clave(identificador: string, ip: string): string {
    return `${identificador.trim().toLowerCase()}|${ip}`;
  }

  /** Lanza 429 si la clave está bloqueada */
  verificar(clave: string): void {
    const r = this.registros.get(clave);
    const ahora = Date.now();
    if (r && r.bloqueadoHasta > ahora) {
      const minutos = Math.ceil((r.bloqueadoHasta - ahora) / 60_000);
      throw new HttpException(
        `Demasiados intentos fallidos. Intenta de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Registra un fallo y devuelve cuántos intentos quedan (0 = quedó bloqueado) */
  registrarFallo(clave: string): number {
    const ahora = Date.now();
    this.limpiarViejos(ahora);
    const r = this.registros.get(clave) ?? { fallos: [], bloqueadoHasta: 0 };
    r.fallos = r.fallos.filter((t) => ahora - t < VENTANA_MS);
    r.fallos.push(ahora);
    if (r.fallos.length >= MAX_FALLOS) {
      r.bloqueadoHasta = ahora + BLOQUEO_MS;
      r.fallos = [];
      this.logger.warn(`Inicio de sesión bloqueado 15 min para ${clave.split('|')[0].replace(/^(.{3}).*$/, '$1***')} desde ${clave.split('|')[1]}`);
      this.registros.set(clave, r);
      return 0;
    }
    this.registros.set(clave, r);
    return MAX_FALLOS - r.fallos.length;
  }

  limpiar(clave: string): void {
    this.registros.delete(clave);
  }

  // Evita que el mapa crezca sin límite
  private limpiarViejos(ahora: number) {
    if (this.registros.size < 5000) return;
    for (const [k, r] of this.registros) {
      if (r.bloqueadoHasta < ahora && r.fallos.every((t) => ahora - t >= VENTANA_MS)) this.registros.delete(k);
    }
  }
}
