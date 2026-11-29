# The Glorp API service (see main.go). Built from this folder:
#   docker build -t glorp-api .
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN go test ./... && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /glorp-api .
# Settings sync's folder, owned by distroless's nonroot user (65532): a new
# named volume mounted on /data starts as a copy of it, owner included.
RUN mkdir -p /data-dir

# Nothing but the program and the certificates it needs for TLS.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /glorp-api /glorp-api
COPY --from=build --chown=65532:65532 /data-dir /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["/glorp-api", "-check"]
ENTRYPOINT ["/glorp-api"]
