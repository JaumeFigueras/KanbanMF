# KanbanMF — top-level convenience targets.
#
#   make docs               build the HTML documentation, every language, into docs/build/site
#   make docs-po            refresh the docs' translation catalogues (docs/locale/)
#   make screenshots        reseed the demo data and retake the manual's screenshots
#   make test               run every test suite: backend, frontend, then e2e
#   make test cov           the same, each with its coverage report
#   make test backend       run one suite: backend, frontend or e2e (TEST_ARGS="-k oauth" to narrow it)
#   make test backend cov   the same, with its coverage report
#   make test e2e HEADED=1  the end-to-end tests, watching them in Chromium
#   make run backend        run the API dev server (auto-reloads)
#   make run frontend       run the Vite dev server (HMR)
#   make deploy             update a production checkout: pull, migrate, restart, build
#
# Everything Python comes from the virtualenv at .venv/, so none of these
# require it to be activated first.

VENV := $(CURDIR)/.venv/bin

# `make run backend` is two goals to make: "run" and "backend". Read the second
# one here and let the no-op rule below swallow it.
TARGET := $(word 2,$(MAKECMDGOALS))

.PHONY: help docs docs-po screenshots test run backend frontend e2e cov deploy

help:
	@sed -n '3,13p' $(MAKEFILE_LIST) | sed 's/^# \?//'

docs:
	$(MAKE) -C docs site SPHINXBUILD="$(VENV)/sphinx-build"

docs-po:
	$(MAKE) -C docs po SPHINXBUILD="$(VENV)/sphinx-build" SPHINXINTL="$(VENV)/sphinx-intl"

# Needs both dev servers running (make run backend / make run frontend). Each
# language's demo users and their boards are deleted and rebuilt first; nothing
# else in the database is touched. See docs/screenshots/seed.py.
SCREENSHOT_LANGUAGES := en ca

screenshots:
	@for lang in $(SCREENSHOT_LANGUAGES); do \
		$(VENV)/python docs/screenshots/seed.py --lang $$lang && \
		$(VENV)/python docs/screenshots/capture.py --lang $$lang || exit 1; \
	done

# `make test` takes words after it, like `make run`, in any order: the suites
# to run (all three when none is named) and `cov` for their coverage reports.
# The suites run in the order below, and make stops at the first one with a
# failing test; coverage is reported only when every test passed. TEST_ARGS
# goes to one suite's test runner, so that suite must be the only one named,
# e.g. make test backend TEST_ARGS="-x -k oauth". A word make test doesn't
# know stops make before anything runs.
SUITES := backend frontend e2e
TEST_ARGS ?=

ifneq ($(filter test,$(MAKECMDGOALS)),)
TEST_WORDS := $(filter-out test,$(MAKECMDGOALS))
ifneq ($(filter-out $(SUITES) cov,$(TEST_WORDS)),)
$(error make test takes $(SUITES) and cov, not "$(filter-out $(SUITES) cov,$(TEST_WORDS))")
endif
TEST_SUITES := $(or $(filter $(TEST_WORDS),$(SUITES)),$(SUITES))
COV := $(filter cov,$(TEST_WORDS))
ifneq ($(TEST_ARGS),)
ifneq ($(words $(TEST_SUITES)),1)
$(error TEST_ARGS needs one suite named, e.g. make test backend TEST_ARGS="-k oauth")
endif
endif
endif

test:
# The backend's tests, against throw-away PostgreSQL databases (see
# backend/test/conftest.py): nothing touches the development database. Its
# coverage: line coverage of src/, summarised in the terminal (files below
# 100 %, with the lines never run) and as browsable HTML in
# backend/coverage-reports/index.html (gitignored).
ifneq ($(filter backend,$(TEST_SUITES)),)
ifeq ($(COV),)
	cd backend && $(VENV)/python -m pytest -q $(TEST_ARGS) ./test
else
	cd backend && $(VENV)/python -m pytest -q $(TEST_ARGS) --cov=./src --no-cov-on-fail \
		--cov-report=term-missing:skip-covered --cov-report=html:./coverage-reports ./test
endif
endif
# The frontend's tests (Vitest, in jsdom, with the backend faked by MSW; see
# frontend/src/test/): no dev server or database needed. TEST_ARGS goes to
# Vitest, e.g. make test frontend TEST_ARGS="src/utils -t sortCards". Its
# coverage: coverage of src/, summarised in the terminal (files below 100 %)
# and as browsable HTML in frontend/coverage-reports/index.html (gitignored).
ifneq ($(filter frontend,$(TEST_SUITES)),)
ifeq ($(COV),)
	cd frontend && npm run test -- $(TEST_ARGS)
else
	cd frontend && npm run test:cov -- $(TEST_ARGS)
endif
endif
# The end-to-end tests (e2e/): the production build in Chromium, against a
# backend and a PostgreSQL that each run starts on free ports and throws away
# (see e2e/conftest.py), so nothing needs to be running first. HEADED=1 shows
# the browser. A failed test leaves a trace in e2e/test-results/ (gitignored).
# Their coverage: the lines of frontend/src that the tests reach in the
# browser (built with source maps), summarised in the terminal: files below
# 100 %, with the lines never run (see e2e/coverage.mjs).
ifneq ($(filter e2e,$(TEST_SUITES)),)
ifeq ($(COV),)
	cd e2e && $(VENV)/python -m pytest -q $(TEST_ARGS) .
else
	cd e2e && E2E_COVERAGE=1 $(VENV)/python -m pytest -q $(TEST_ARGS) . && node coverage.mjs
endif
endif

run:
ifeq ($(TARGET),backend)
	cd backend && $(VENV)/uvicorn src.main:app --reload
else ifeq ($(TARGET),frontend)
	cd frontend && npm run dev
else
	@echo "usage: make run [backend|frontend]" >&2; exit 1
endif

# Consumed by `run` and `test`; nothing to do on their own.
backend frontend e2e cov:
	@:

# Run on the server, from the production checkout. make stops at the first
# failing step, so a failed pull, install or migration leaves the old backend
# running. The installs are no-ops when nothing changed.
deploy:
	git pull
	$(VENV)/pip install -q -r backend/requirements.txt
	cd backend && $(VENV)/alembic upgrade head
	sudo systemctl restart kanbanmf-backend
	cd frontend && npm ci && npm run build
