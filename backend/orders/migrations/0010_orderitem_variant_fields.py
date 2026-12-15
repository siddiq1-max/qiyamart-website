from decimal import Decimal
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('orders', '0009_alter_orderitem_product'),
        ('products', '0008_next_day_delivery_variants_stock_scale'),
    ]

    operations = [
        migrations.AddField(
            model_name='orderitem',
            name='variant_weight',
            field=models.CharField(blank=True, default='', max_length=50),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='unit_multiplier',
            field=models.DecimalField(decimal_places=4, default=Decimal('1.0000'), max_digits=10),
        ),
    ]
