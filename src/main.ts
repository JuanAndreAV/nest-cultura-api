import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { CommandFactory } from 'nest-commander/src/command.factory';


async function bootstrap() {
  
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  // Encabezados de seguridad. La API responde JSON a otro origen (el front), por eso
  // se permite cross-origin en CORP; CORS sigue limitando quién puede leer respuestas.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.enableCors(
    {
      origin: [
        'https://culturagirardota.org',
        'https://www.culturagirardota.org',
        'http://localhost:4200',
        'https://giaradotaescultura.web.app'],
        credentials: true
      
      }

  );//configuración de cors
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      
    })
  )
  const port = process.env.PORT || 8080;
  await app.listen(port, '0.0.0.0');
//await CommandFactory.run(AppModule, ['log', 'warn', 'error']);
  
}
bootstrap();
