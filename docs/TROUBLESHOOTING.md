# Dépannage — SENTINEL-AGENTIC-SOC

## Je ne peux plus me connecter en SSH
Le pare-feu (`ENABLE_UFW=true`) n'autorise le SSH que depuis `ADMIN_CIDR` + l'IP
admin détectée à l'install. Depuis la **console de la VM** :
```bash
sudo ufw allow 22/tcp                 # autoriser partout (voir note sécurité)
# persistant :
echo 'ADMIN_CIDR="0.0.0.0/0"' | sudo tee -a /etc/sentinel-soc/sentinel-soc.conf
```

## Le manager Wazuh ne démarre pas (« Configuration error », csyslogd 1230)
Un élément invalide dans `ossec.conf` (souvent un bloc collé à la main, ou un
`<ossec_config>` imbriqué). **N'éditez jamais `ossec.conf` à la main.**
```bash
sudo /var/ossec/bin/wazuh-control start 2>&1 | head -20   # voir l'élément fautif
# restauration propre :
sudo cp -a /var/backups/sentinel-soc/originals/var/ossec/etc/ossec.conf /var/ossec/etc/ossec.conf
sudo /var/ossec/bin/wazuh-analysisd -t && sudo systemctl restart wazuh-manager
# réappliquer les intégrations SENTINEL :
sudo ./install/sentinel-agentic-soc-install.sh --only ai_pipeline,soar,vuln_detector,firewall --force
```

## Dashboard : « API is down » / « Error getting the authorization token »
Les comptes API Wazuh (`wazuh`, `wazuh-wui`) sont désalignés des secrets stockés.
```bash
sudo sentinel-soc resync-api-password     # réaligne automatiquement + redémarre le dashboard
```
Si l'IP est bloquée (ERROR3099, trop de tentatives) : `sudo systemctl restart wazuh-manager` lève le blocage.

## Le dashboard SIEM affiche « shards failed » (manager.name/agent.name = text)
Un template d'index composable a pu écraser le mapping Wazuh.
```bash
sudo sentinel-soc fix-index-mapping           # répare le template, liste les indices cassés
sudo sentinel-soc fix-index-mapping --delete  # supprime les indices cassés (recréés proprement)
```

## La liste des tenants est vide alors que j'en ai créé
`map.tsv` a pu être réécrit. La réconciliation depuis l'indexeur le restaure :
```bash
sudo ./install/sentinel-agentic-soc-install.sh --only tenant_base --force
sudo systemctl restart sentinel-console
```

## Le copilot répond « 0 alerte » — lit-il bien les données ?
Il interroge réellement l'indexeur (voir « Plan et requête générés » sous sa
réponse). Vérifiez qu'il y a des données :
```bash
PW=$(sudo sentinel-soc show-password admin)
curl -sk -u admin:"$PW" 'https://localhost:9200/wazuh-alerts-*/_count'
```
Générez de l'activité de test : `sudo sentinel-soc pentest-run`.

## L'installation s'arrête sur un conflit de port (frontal nginx)
Depuis la v4.38.2, un conflit sur le port 80/443 est détecté **dès le preflight**
(en ~30 s, avant la longue installation Wazuh) et non plus seulement à la phase
`reverse_proxy`. Le message nomme le service coupable. Deux cas fréquents :

- **`port 80 deja utilise par : <service>` / `port 443 ...`** — un autre service
  (Apache, un conteneur publiant 80/443, une instance nginx résiduelle) occupe le
  port. Identifiez-le et libérez-le, puis relancez (`sudo bash ./bootstrap.sh`,
  les phases terminées sont ignorées) :
  ```bash
  sudo ss -ltnp 'sport = :80' ; sudo ss -ltnp 'sport = :443'
  # ex. arrêter Apache : sudo systemctl disable --now apache2
  ```
- **`configuration nginx invalide`** — le détail de `nginx -t` est affiché
  juste au-dessus ; corrigez la cause (certificat/clé absents, FQDN) puis relancez.

> Note : avant la v4.38.1, ce blocage apparaissait sous la forme obscure
> `nginx.service is not active, cannot reload` — le frontal est désormais
> (re)démarré (pas seulement rechargé) et son état est vérifié.

## Journaux utiles
```bash
sudo journalctl -u wazuh-manager -n 50 --no-pager
sudo journalctl -u sentinel-ai-engine -n 50 --no-pager
sudo journalctl -u sentinel-console -n 50 --no-pager
sudo tail -f /var/log/sentinel-soc/install-*.log
```
