#!/usr/bin/perl
# Tests for the translation catalogues and how a language is picked.
# Run from plugin/: prove -I. -It/lib t/
use strict;
use warnings;
use utf8;
use Test::More;
use JSON ();
use FindBin;

use Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N;

my $I   = 'Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N';
my $DIR = "$FindBin::Bin/../Koha/Plugin/Com/LightwaveLibrary/DashboardPlus";
my @codes = map { $_->{code} } @{ $I->can('languages')->() };

sub slurp { open my $fh, '<:raw', shift or die $!; local $/; <$fh> }
sub placeholders { my %p = map { $_ => 1 } ( shift // '' ) =~ /\{(\w+)\}/g; join ',', sort keys %p }

subtest 'picking a language' => sub {
    my $r = $I->can('resolve');
    is $r->('es-ES'), 'es', 'region falls back to the base language';
    is $r->('fr_CA'), 'fr', 'underscore tags work';
    is $r->('cy-GB'), 'cy';
    is $r->('de-DE'), 'en', 'unknown languages use English';
    is $r->(undef),   'en';
    is $r->('../en'), 'en', 'no path tricks';
    is $codes[0], 'en', 'English is listed first';
    is_deeply [ sort grep { $_ ne 'en' } @codes ], [qw(cy es fr ga gd)], 'ships es fr cy gd ga';
};

my $en = JSON->new->utf8->decode( slurp("$DIR/i18n/en.json") );

subtest 'every catalogue' => sub {
    for my $code (@codes) {
        my $t = JSON->new->utf8->decode( slurp("$DIR/i18n/$code.json") );
        ok length $t->{_language}, "$code names itself";
        for my $k ( sort keys %$t ) {
            ok exists $en->{$k}, "$code: $k is a key English has";
            is placeholders( $t->{$k} ), placeholders( $en->{$k} ), "$code: $k keeps its placeholders";
        }
        my @missing = grep { !exists $t->{$_} } sort keys %$en;
        is "@missing", '', "$code has every key";
    }
};

subtest 'English fills the gaps' => sub {
    local $Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N::DIR = $DIR . '/i18n';
    my $es = $I->new('es-MX');
    is $es->code, 'es';
    is $es->t('cfg_cancel'), 'Cancelar';
    is $es->t( 'cfg_refresh_hint', { min => 15 } ), 'Mínimo 15.', 'Template Toolkit style arguments';
    is $es->t('no_such_key'), 'no_such_key', 'unknown keys show the key';
};

subtest 'the script and the configure page use only keys English has' => sub {
    my $js = slurp("$DIR/js/dashboard.js");
    my $tt = slurp("$DIR/configure.tt");
    my %used = map { $_ => 1 } ( $js =~ /\bT\('(\w+)'/g ), ( $tt =~ /\bT\.(?:t|html)\('(\w+)'/g );
    ok scalar( keys %used ) > 15, 'finds the keys';
    is join( ',', grep { !exists $en->{$_} } sort keys %used ), '', 'all in en.json';
    is join( ',', grep { !$used{$_} && !/^_/ } sort keys %$en ), '', 'and en.json has no unused keys';
};

done_testing;
