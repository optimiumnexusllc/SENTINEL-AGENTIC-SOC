# SENTINEL-AGENTIC-SOC — cibles de commodité
INSTALLER := install/sentinel-agentic-soc-install.sh

.PHONY: help lint check deploy dry-run version

help:            ## affiche cette aide
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

lint:            ## contrôle syntaxe + shellcheck (erreurs)
	bash -n $(INSTALLER)
	bash -n bootstrap.sh
	shellcheck -S error $(INSTALLER) bootstrap.sh

check:           ## lint + équilibre des heredocs + compilation des modules Python
	@$(MAKE) lint
	@open=$$(grep -c "<<'SENTINEL_EMBED_EOF'" $(INSTALLER)); close=$$(grep -cx "SENTINEL_EMBED_EOF" $(INSTALLER)); \
	 echo "heredocs EMBED $$open/$$close"; [ "$$open" = "$$close" ]
	@python3 -c "import re,subprocess,sys,tempfile,os; \
s=open('$(INSTALLER)').read(); \
pat=re.compile(r'cat >\"\\\$$[^\"]*?/([A-Za-z0-9_]+\\.py)\" <<'\''SENTINEL_EMBED_EOF'\''\n(.*?)\nSENTINEL_EMBED_EOF',re.S); \
d=tempfile.mkdtemp(); f=0; n=0; \
[ (open(os.path.join(d,nm),'w').write(b+'\n'), (f:=f+subprocess.run([sys.executable,'-I','-m','py_compile',os.path.join(d,nm)]).returncode!=0)) for nm,b in pat.findall(s) ]; \
print('modules Python OK')"

version:         ## affiche la version de l'installateur
	@grep -m1 'readonly SENTINEL_VERSION=' $(INSTALLER) | sed -E 's/.*"([0-9.]+)".*/\1/'

dry-run:         ## plan d'exécution sans modification (nécessite root)
	sudo ./bootstrap.sh --dry-run

deploy:          ## déploie la plateforme (nécessite root)
	sudo ./bootstrap.sh
