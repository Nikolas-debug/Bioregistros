#!/bin/bash
# Prepara un Ubuntu LTS nuevo. Se corre una vez, como root, desde el Mac:
#   ssh root@IP 'bash -s' < deploy/preparar-servidor.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if [ ! -s /root/.ssh/authorized_keys ]; then
  echo "root no tiene llave SSH: se detiene para no dejar el servidor sin acceso." >&2
  exit 1
fi

apt-get update
apt-get -y upgrade
apt-get -y install ca-certificates curl ufw unattended-upgrades cron

echo "==> Docker (repositorio oficial)"
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

echo "==> Usuario deploy"
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos '' deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
[ -f /home/deploy/.ssh/authorized_keys ] ||
  install -m 600 -o deploy -g deploy /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
install -d -m 750 -o deploy -g deploy /opt/stonemills
install -d -m 700 -o deploy -g deploy /opt/stonemills/backups

echo "==> SSH solo con llave"
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' \
  > /etc/ssh/sshd_config.d/00-stonemills.conf
sshd -t
systemctl reload ssh || systemctl restart ssh

echo "==> Firewall"
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> Memoria de respaldo (swap)"
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Parches automáticos y copia diaria (2:00 a. m. en Colombia)"
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
  > /etc/apt/apt.conf.d/20auto-upgrades
echo '0 7 * * * deploy /opt/stonemills/respaldo.sh >> /opt/stonemills/backups/respaldo.log 2>&1' \
  > /etc/cron.d/stonemills-respaldo

echo "Listo."
