from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('orders', '0007_order_shipping_address'),
    ]

    operations = [
        migrations.AlterField(
            model_name='order',
            name='payment_method',
            field=models.CharField(
                choices=[
                    ('COD', 'Cash on Delivery'),
                    ('UPI', 'UPI'),
                    ('CARD', 'Card'),
                    ('PAYU', 'PayU'),
                    ('WALLET', 'Wallet'),
                    ('WALLET_SPLIT', 'Wallet + Online/COD'),
                ],
                default='COD',
                max_length=20,
            ),
        ),
    ]
