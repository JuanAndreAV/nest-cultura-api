import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { ThrottlerException, ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { ipCliente } from './ip-cliente';

/** Límite de peticiones por IP real del visitante (no por la IP del balanceador) */
@Injectable()
export class ThrottlerIpGuard extends ThrottlerGuard {
  private readonly logger = new Logger('LimitePeticiones');

  protected async getTracker(req: Record<string, any>): Promise<string> {
    return ipCliente(req as any);
  }

  protected async throwThrottlingException(context: ExecutionContext, detalle: ThrottlerLimitDetail): Promise<void> {
    const req = context.switchToHttp().getRequest();
    this.logger.warn(`Límite superado: ${req.method} ${req.originalUrl ?? req.url} desde ${detalle.tracker}`);
    // La librería entrega estos tiempos en segundos
    const segundos = Math.max(1, detalle.timeToBlockExpire > 0 ? detalle.timeToBlockExpire : detalle.timeToExpire);
    throw new ThrottlerException(`Demasiadas solicitudes. Intenta de nuevo en ${segundos} segundos.`);
  }
}
