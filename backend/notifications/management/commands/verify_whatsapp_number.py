import requests
from django.core.management.base import BaseCommand
from django.conf import settings


class Command(BaseCommand):
    help = 'Check and verify WhatsApp phone number status with Meta Cloud API'

    def add_arguments(self, parser):
        parser.add_argument(
            '--status',
            action='store_true',
            help='Check current WhatsApp phone number verification status with Meta'
        )
        parser.add_argument(
            '--request',
            action='store_true',
            help='Request 6-digit verification code via SMS from Meta API'
        )
        parser.add_argument(
            '--code',
            type=str,
            help='Submit 6-digit verification code to Meta API'
        )

    def handle(self, *args, **options):
        access_token = getattr(settings, 'WHATSAPP_ACCESS_TOKEN', None)
        phone_number_id = getattr(settings, 'WHATSAPP_PHONE_NUMBER_ID', None)
        waba_id = getattr(settings, 'WHATSAPP_WABA_ID', None)
        api_version = getattr(settings, 'WHATSAPP_API_VERSION', 'v23.0')

        if not access_token or not phone_number_id:
            self.stdout.write(self.style.ERROR('WhatsApp credentials missing in settings.'))
            return

        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }

        if options['status']:
            self.check_status(phone_number_id, waba_id, api_version, headers)
        elif options['request']:
            self.request_code(phone_number_id, api_version, headers)
        elif options['code']:
            self.register_code(phone_number_id, options['code'], api_version, headers)
        else:
            self.check_status(phone_number_id, waba_id, api_version, headers)

    def check_status(self, phone_number_id, waba_id, api_version, headers):
        url = f'https://graph.facebook.com/{api_version}/{phone_number_id}'
        res = requests.get(url, headers=headers)
        self.stdout.write(f'--- Phone Number Meta Details ---')
        if res.status_code == 200:
            data = res.json()
            self.stdout.write(f"ID: {data.get('id')}")
            self.stdout.write(f"Verified Name: {data.get('verified_name')}")
            self.stdout.write(f"Display Phone Number: {data.get('display_phone_number')}")
            self.stdout.write(f"Quality Rating: {data.get('quality_rating')}")
            self.stdout.write(f"Code Verification Status: {data.get('code_verification_status')}")
            
            status = data.get('code_verification_status')
            if status == 'VERIFIED' or status == 'CONNECTED':
                self.stdout.write(self.style.SUCCESS('\nWhatsApp Phone Number is VERIFIED & READY to send messages!'))
            else:
                self.stdout.write(self.style.WARNING(f'\nStatus is {status}. Run python manage.py verify_whatsapp_number --request to request SMS code.'))
        else:
            self.stdout.write(self.style.ERROR(f"Error {res.status_code}: {res.text}"))

    def request_code(self, phone_number_id, api_version, headers):
        url = f'https://graph.facebook.com/{api_version}/{phone_number_id}/request_code'
        payload = {
            'code_method': 'SMS',
            'language': 'en_US'
        }
        self.stdout.write('Requesting 6-digit SMS verification code from Meta...')
        res = requests.post(url, json=payload, headers=headers)
        if res.status_code in [200, 201]:
            self.stdout.write(self.style.SUCCESS('SMS Verification Code successfully requested! Check phone SMS.'))
            self.stdout.write(self.style.WARNING('Run: python manage.py verify_whatsapp_number --code <6-digit-code> to verify.'))
        else:
            self.stdout.write(self.style.ERROR(f'Failed to request code ({res.status_code}): {res.text}'))

    def register_code(self, phone_number_id, code, api_version, headers):
        url = f'https://graph.facebook.com/{api_version}/{phone_number_id}/register'
        payload = {
            'messaging_product': 'whatsapp',
            'pin': str(code).strip()
        }
        self.stdout.write(f'Submitting code {code} to Meta API...')
        res = requests.post(url, json=payload, headers=headers)
        if res.status_code in [200, 201]:
            self.stdout.write(self.style.SUCCESS('Phone Number successfully registered & verified with Meta WhatsApp Cloud API!'))
        else:
            self.stdout.write(self.style.ERROR(f'Verification failed ({res.status_code}): {res.text}'))
