import { MigrationInterface } from 'typeorm';

// The earlier RefactorBuffTuongTacSemantics migration already made these changes.
export class RenameBuffParticipantsToBuffRequests1796600000000 implements MigrationInterface {
  public async up(): Promise<void> {}

  public async down(): Promise<void> {}
}
