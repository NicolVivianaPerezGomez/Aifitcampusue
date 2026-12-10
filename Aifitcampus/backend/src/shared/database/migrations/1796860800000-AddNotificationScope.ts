
import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotificationScope1796860800000
  implements MigrationInterface {

  name = "AddNotificationScope1796860800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columnExists = await queryRunner.hasColumn(
      "public.notifications",
      "notification_scope"
    );

    if (!columnExists) {
      await queryRunner.query(`
        ALTER TABLE public.notifications
        ADD COLUMN notification_scope VARCHAR NOT NULL DEFAULT 'GENERAL'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const columnExists = await queryRunner.hasColumn(
      "public.notifications",
      "notification_scope"
    );

    if (columnExists) {
      await queryRunner.query(`
        ALTER TABLE public.notifications
        DROP COLUMN notification_scope
      `);
    }
  }
}
