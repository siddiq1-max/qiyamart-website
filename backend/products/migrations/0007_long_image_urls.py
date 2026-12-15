# Allow long externally hosted image URLs (e.g. image-search links) in image fields.
# Widening a varchar is a metadata-only change on PostgreSQL; no data is touched.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0006_category_hierarchy_subcategory_sku'),
    ]

    operations = [
        migrations.AlterField(
            model_name='category',
            name='icon',
            field=models.ImageField(blank=True, max_length=2000, null=True, upload_to='categories/icons/'),
        ),
        migrations.AlterField(
            model_name='productimage',
            name='image',
            field=models.ImageField(max_length=2000, upload_to='products/'),
        ),
    ]