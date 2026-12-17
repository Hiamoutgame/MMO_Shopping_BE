import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { BuffTuongTacSeedService } from './buff-tuong-tac-seed.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);

  const seedService = app.get(BuffTuongTacSeedService);

  try {
    console.log('🌱 Starting Buff Tương Tác seed...');
    await seedService.seed();
    console.log('✅ Seed completed successfully!');
  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  } finally {
    await app.close();
  }
}

void bootstrap();
