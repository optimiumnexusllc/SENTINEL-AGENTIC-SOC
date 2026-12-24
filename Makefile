# SENTINEL-AGENTIC-SOC — cibles de commodité
#
# Point d'entrée robuste : les cibles d'exécution appellent « bash ./bootstrap.sh »
# et non « ./bootstrap.sh ». Ainsi, même si le clone a perdu le bit exécutable
# (vieux checkout, archive ZIP, partage réseau), « make install » fonctionne —
# plus de « ./bootstrap.sh: command not found ».
INSTALLER := install/sentinel-agentic-soc-install.sh
BOOTSTRAP := bootstrap.sh

.PHONY: help lint check test preflight install deploy dry-run version

help:            ## affiche cette aide
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

lint:            ## contrôle syntaxe + shellcheck (erreurs)
	bash -n $(INSTALLER)
	bash -n $(BOOTSTRAP)
	shellcheck -S error $(INSTALLER) $(BOOTSTRAP)

check:           ## lint + équilibre des heredocs + tests unitaires shell
	@$(MAKE) lint
	@open=$$(grep -c "<<'SENTINEL_EMBED_EOF'" $(INSTALLER)); close=$$(grep -cx "SENTINEL_EMBED_EOF" $(INSTALLER)); \
	 echo "heredocs EMBED $$open/$$close"; [ "$$open" = "$$close" ]
	@$(MAKE) test

test:            ## porte locale complète : tests shell + Python (miroir de la CI)
	@for t in tests/test_nginx_up.sh tests/test_wazuh_series_guard.sh \
	          tests/test_check_command.sh tests/test_bootstrap_check.sh; do \
	  echo "== $$t =="; bash "$$t" || exit 1; \
	done
	@echo "== Python : copilot ==";  python3 -m unittest tests/test_copilot_pipeline.py
	@echo "== Python : scale ==";    python3 -m unittest discover -s scale/tests
	@echo "== Python : content ==";  python3 -m unittest discover -s content/tests

version:         ## affiche la version de l'installateur
	@grep -m1 'readonly SENTINEL_VERSION=' $(INSTALLER) | sed -E 's/.*"([0-9.]+)".*/\1/'

preflight:       ## diagnostic hôte en lecture seule (ports, série Wazuh, ressources) — root
	sudo bash ./$(BOOTSTRAP) check

install deploy:  ## déploie la plateforme — insensible au bit exécutable (root)
	sudo bash ./$(BOOTSTRAP)

dry-run:         ## plan d'exécution sans modification (root)
	sudo bash ./$(BOOTSTRAP) --dry-run
