### appgeo

appgeo

### Installation

You can install this app using the [bench](https://github.com/frappe/bench) CLI:

```bash
cd $PATH_TO_YOUR_BENCH
bench get-app $URL_OF_THIS_REPO --branch 16
bench install-app appgeo
```

### Dataplatform local development

Dataplatform backend lives in `appgeo/dataplatform__manager` and is used by
`frontend_dataplatform`. To run this module locally without Docker, use the
native bench + Next.js guide:

```bash
../../frontend_dataplatform/LOCAL_DEV.md
```

### Contributing

This app uses `pre-commit` for code formatting and linting. Please [install pre-commit](https://pre-commit.com/#installation) and enable it for this repository:

```bash
cd apps/appgeo
pre-commit install
```

Pre-commit is configured to use the following tools for checking and formatting your code:

- ruff
- eslint
- prettier
- pyupgrade

### License

mit
