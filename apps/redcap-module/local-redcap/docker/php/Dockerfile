FROM php:8.3-apache

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libpng-dev libjpeg62-turbo-dev libfreetype6-dev libzip-dev libicu-dev \
      libxml2-dev libmagickwand-dev ghostscript msmtp msmtp-mta default-mysql-client \
 && docker-php-ext-configure gd --with-freetype --with-jpeg \
 && docker-php-ext-install -j"$(nproc)" mysqli gd zip intl \
 && pecl install imagick && docker-php-ext-enable imagick \
 && rm -rf /var/lib/apt/lists/*

COPY php.ini /usr/local/etc/php/conf.d/redcap.ini
COPY msmtprc /etc/msmtprc

# REDCap stores uploaded files here (outside the web root), set in the Control Center.
RUN mkdir -p /var/redcap/edocs && chown -R www-data:www-data /var/redcap \
 && a2enmod rewrite headers
