
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";

@Entity({ name: "department_notifications" })
@Unique(["notificationId", "department"])
export class DepartmentNotificationModel {

  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    type: "integer",
    name: "notification_id",
  })
  notificationId!: number;

  @Column({
    type: "varchar",
  })
  department!: string;
}
