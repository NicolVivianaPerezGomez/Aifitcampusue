import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConnectionService } from '../../../core/offline/services/connection.service';
import { SyncService } from '../../../core/offline/services/sync.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';
import { PwaUpdateService } from '../../../core/services/pwa-update.service';

@Component({
  selector: 'app-pwa-banners',
  templateUrl: './pwa-banners.html',
  styleUrl: './pwa-banners.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PwaBanners {
  protected readonly install = inject(PwaInstallService);
  protected readonly update = inject(PwaUpdateService);
  protected readonly connection = inject(ConnectionService);
  protected readonly sync = inject(SyncService);
}
