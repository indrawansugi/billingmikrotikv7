version: '3.8'
services:
  isp-billing:
    build: .
    container_name: isp-billing-system
    ports:
      - "3124:3124"
    volumes:
      - isp-billing-data:/app/data
    restart: unless-stopped

volumes:
  isp-billing-data:
