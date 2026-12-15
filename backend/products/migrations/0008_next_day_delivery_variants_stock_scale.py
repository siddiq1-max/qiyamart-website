from decimal import Decimal
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0007_long_image_urls'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='is_next_day_delivery',
            field=models.BooleanField(db_index=True, default=False, help_text='Enable Next Day Delivery for this product'),
        ),
        migrations.AddField(
            model_name='product',
            name='stock_unit',
            field=models.CharField(blank=True, default='pcs', help_text='Scale/unit for stock (e.g. kg, g, L, ml, pcs, pack)', max_length=20),
        ),
        migrations.AddField(
            model_name='product',
            name='variants',
            field=models.JSONField(blank=True, default=list, help_text="Structured variant list: [{'weight': '1kg', 'price': 60, 'unit_multiplier': 1.0}, ...]"),
        ),
        migrations.AddField(
            model_name='product',
            name='variants_text',
            field=models.CharField(blank=True, default='', help_text="Comma-separated variants e.g. '1kg: 60, 500g: 35'", max_length=500),
        ),
        migrations.AlterField(
            model_name='product',
            name='stock',
            field=models.DecimalField(decimal_places=2, default=Decimal('0.00'), help_text='Stock quantity (supports decimals e.g. 10.0 or 9.5)', max_digits=10),
        ),
        migrations.AddIndex(
            model_name='product',
            index=models.Index(fields=['is_next_day_delivery'], name='prod_next_day_idx'),
        ),
    ]
